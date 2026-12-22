/** Wall-mounted defences and opening lotuses share possession circles and well feeds. */
import { shieldLine } from './shield-line';
import { Lotus } from './lotus';
import * as THREE from 'three';
import { TERRAIN, WALL, BSTEP, MAX_SEATS, WELL, crystalState, glassFront, glassRunning, pedestalNear, possessed, siteOf, wellDry, type BatterySite, type World } from '@wizard-sim/sim';
import { glyphIds, setGlyphState } from '../world/kit-glyph';
import { hasKitModel, kitModel, M } from '../world/kit-render';
import { stutter, type BatteryWell } from '../world/battery-well';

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

/** Ticks one pulse of the well's crystal lasts. */
const PULSE_TICKS = 96;

export class BatteryView {
  private called = -PULSE_TICKS;
  readonly group = new THREE.Group();
  private site: BatterySite | null = null;
  private line?: ReturnType<typeof shieldLine>;
  /** The kit's loadedAt when this was built. */
  private builtOn = NaN;
  private heads: THREE.Object3D[] = [];
  private circles: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = [];
  private stakes = new THREE.Group();
  private feeds: string[] = [];
  /** The feed lines have been set once, so from now on they ease. */
  private fed = false;
  private world: World | null = null;
  /** Which of the battery's made models were loaded when it was built (madeModels()): built again once more load. */
  private made = -1;

  /** `effects`: the effects' scene (fx/stage.ts), for what burns. */
  constructor(parent: THREE.Object3D, private readonly effects: THREE.Object3D) {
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

  /** Bring the battery's stand-ins up to the world (built once per room that has one). */
  sync(w: World, ground: Ground, kit: KitGround, look: THREE.Vector3): void {
    if (!w.battery || !siteOf(w.def).towers.length || !siteOf(w.def).well) {
      if (this.world) for (const well of kit.wells) well.pose({ is: 'healthy', k: 0 }, 0);   // a well seen with no battery in play stands whole
      this.show(false); this.world = null; return;
    }
    // a room entered before its art loaded is built with stand-ins, and again once the models arrive
    // (and one entered from another scene's room, while that scene still stands, again on its own)
    if (siteOf(w.def) !== this.site || kit.loadedAt !== this.builtOn || (!this.site.lotus && madeModels() !== this.made)) this.build(w, ground, kit);
    if (this.world !== w) { this.world = w; this.fed = false; this.called = -PULSE_TICKS; }
    this.show(true);
    // the shield's channel and pylons wake with the glass: the battery's own till the breach, then all of them as it comes back past each
    const back = glassFront(w), whole = w.battery.wellT[2] === 0 && w.walls.type[0] === WALL.barrier && w.walls.owner[0] === TERRAIN;
    // the jam sputters only for someone near enough to see it
    const held = back !== undefined && !glassRunning(w) && ground(back, this.site!.wallY).distanceTo(look) < 70;
    this.line?.update(back ?? (whole ? this.site!.gate[0] : Infinity), held, w.clock[0] / 60);
    const b = w.battery, step = w.enc.state[1], on = w.enc.state[0] !== 0;
    const live = !wellDry(w) || b.wellT[2] >= Math.round(WELL.relit * 60);
    // each head points where its driver aims, else straight out
    for (let k = 0; k < this.heads.length; k++) {
      const s = b.drive.indexOf(k);
      const head = this.heads[k];
      if (head instanceof Lotus) {
        head.pose(w, s, live, b.wellT[2] > 0, b.wellT[2] > 0 ? 0 : 1 - b.flow[0]);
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
      this.circles[k].material.opacity = !live ? 0.08 : taken ? 0.25 : near ? 0.95 : 0.55;
    }
    // the stakes break as the lesson moves on from your arrival
    this.stakes.visible = !on || step === BSTEP.arrive;
    // the feed lines carry the well's flow: out once it's dry, back with the repair
    const level = b.wellT[2] > 0 ? Math.min(1, b.wellT[2] / (WELL.relit * 60)) : wellDry(w) ? 0 : step === BSTEP.breath ? b.flow[0] : 0.35 + 0.65 * b.flow[0];
    // the crystal (world/battery-well.ts), with three beats of its light after a press too far off to mend it
    const crystal = crystalState(w), t = w.clock[0] / 60, age = (w.clock[0] - this.called) / PULSE_TICKS;
    const call = age >= 0 && age < 1 ? Math.abs(Math.sin(age * 3 * Math.PI)) * (1 - age / 2) : 0;
    for (const well of kit.wells) well.pose(crystal, t, call);
    // as the crystal fails its lines cut in and out with it, one of them always out; as it bursts the last light swells and runs out along them
    const fails = crystal.is === 'failing' ? crystal.k : 0, last = crystal.is === 'burst' && crystal.k * WELL.burst < 0.12, brim = b.wellT[2] > 0 ? 1.4 : 1;
    const dark = fails ? Math.floor(t / 1.5) % this.feeds.length : -1, fade = !this.fed ? 0 : fails ? 0.12 : last ? 0.08 : 0.6;
    this.feeds.forEach((id, k) => setGlyphState(id, last ? 1.4 : k === dark ? 0 : brim * level * stutter(20 + k, t, fails), fade));
    this.fed = true;
  }

  /** The crystal pulses from tick `tick` (EV.wellCall). */
  pulse(tick: number): void { if (tick < this.called || tick - this.called >= PULSE_TICKS) this.called = tick; }

  private show(on: boolean): void { this.group.visible = on; if (this.line) this.line.fires.visible = on; }

  private build(w: World, ground: Ground, kit: KitGround): void {
    this.group.clear();
    this.heads = []; this.circles = []; this.stakes = new THREE.Group();
    const site = siteOf(w.def);
    this.site = site; this.made = madeModels(); this.builtOn = kit.loadedAt; this.fed = false;
    this.line?.dispose();
    this.line = site.lotus ? shieldLine(site, ground, (x, y) => { const p = ground(x, y); return kit.heightAt(p.x, p.z); }) : undefined;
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
      const ring = new THREE.Mesh(new THREE.RingGeometry(site.lotus ? 1.12 : 1.25, site.lotus ? 1.24 : 1.6, 40), new THREE.MeshBasicMaterial({ color: 0xff8a3a, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
      ground(x, y, p);
      ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, p.y + (site.lotus ? 0.105 : 0.04), p.z);
      this.circles.push(ring); this.group.add(ring);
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

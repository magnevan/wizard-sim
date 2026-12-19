/** The opening's lotus batteries, possession circles and the well's feed lines. */
import { Lotus } from './lotus';
import * as THREE from 'three';
import { MAX_SEATS, WELL, pedestalNear, siteOf, wellDry, type BatterySite, type World } from '@wizard-sim/sim';
import { glyphIds, setGlyphState } from '../lab/kit-glyph';
import { setWellLight } from '../lab/kit-lights';

type Ground = (x: number, y: number, out?: THREE.Vector3) => THREE.Vector3;

export class BatteryView {
  readonly group = new THREE.Group();
  private site: BatterySite | null = null;
  private heads: Lotus[] = [];
  private circles: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = [];
  private feeds: string[] = [];
  private feedLevel = -1;
  private world: World | null = null;

  constructor(parent: THREE.Object3D) {
    this.group.name = 'battery';
    parent.add(this.group);
  }

  /** Where seat i is drawn while it drives a defence (Bodies3D.standAt), or null. */
  standAt(w: World, i: number): readonly [number, number] | null {
    return w.battery && i < MAX_SEATS && w.battery.drive[i] >= 0 ? [w.battery.homeX[i], w.battery.homeY[i]] : null;
  }

  /** Where seat i's spells leave while it drives a defence (sim x, height m, sim y), or null. */
  castAt(w: World, i: number, ground: Ground): [number, number, number] | null {
    if (!w.battery || i >= MAX_SEATS || w.battery.drive[i] < 0) return null;
    const x = w.bodies.x[i], y = w.bodies.y[i];
    const a = w.mode.possession!.face(w, i) * Math.PI * 2;
    return [x + 2.45 * Math.cos(a), ground(x, y).y + 3.2, y + 2.45 * Math.sin(a)];
  }

  sync(w: World, ground: Ground): void {
    if (!w.battery || !siteOf(w.def).towers.length || !siteOf(w.def).well) {
      if (this.world) setWellLight(1);   // a well seen with no battery in play stands lit
      this.group.visible = false; this.world = null; return;
    }
    if (siteOf(w.def) !== this.site) this.build(w, ground);
    if (this.world !== w) { this.world = w; this.feedLevel = -1; }
    this.group.visible = true;
    const b = w.battery;
    // a circle glows while its defence can be taken (someone near it could step up), dim while it's taken or dead
    const live = !wellDry(w) || b.wellT[2] >= Math.round(WELL.relit * 60);
    for (let k = 0; k < this.circles.length; k++) {
      this.heads[k].pose(w, b.drive.indexOf(k), live, b.wellT[2] > 0);
      let near = false;
      for (let s = 0; s < MAX_SEATS && !near; s++) if (w.seats.active[s] && pedestalNear(w, s) === k) near = true;
      const taken = b.drive.includes(k);
      this.circles[k].material.opacity = !live ? 0.08 : taken ? 0.25 : near ? 0.95 : 0.55;
    }
    // the feed lines carry the well's flow: out once it's dry, back with the repair
    const level = b.wellT[2] > 0 ? Math.min(1, b.wellT[2] / (WELL.relit * 60)) : wellDry(w) ? 0 : 0.35 + 0.65 * b.flow[0];
    if (Math.abs(level - this.feedLevel) > 0.02) {
      const fresh = this.feedLevel < 0;
      this.feedLevel = level;
      for (const id of this.feeds) setGlyphState(id, level, fresh ? 0 : 0.6);
      // and the well's crystal (lab/kit-lights.ts): lit while it flows, dark once it's dry
      setWellLight(level);
    }
  }

  private build(w: World, ground: Ground): void {
    this.group.clear();
    this.heads = []; this.circles = [];
    const site = siteOf(w.def);
    this.site = site; this.feedLevel = -1;
    const p = new THREE.Vector3();
    for (const [x, y] of site.towers) {
      const head = new Lotus();
      ground(x, y, head.position);
      this.heads.push(head); this.group.add(head);
    }
    for (const [x, y] of site.circles) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.12, 1.24, 40), new THREE.MeshBasicMaterial({ color: 0xff8a3a, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
      ground(x, y, p);
      ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, p.y + 0.105, p.z);
      this.circles.push(ring); this.group.add(ring);
    }
    // the scene's feed lines: its glyph paths named feed-* (tools/kit/scenes/battery.scene.json)
    this.feeds = glyphIds().filter((id) => /(^|\.)feed-/.test(id));
  }
}

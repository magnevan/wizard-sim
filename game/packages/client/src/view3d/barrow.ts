/**
 * The barrow in plain blocks (sim barrow.ts): its walls, laid from the room's own rock, and what moves in it. A wall is as tall as it can be
 * without hiding the floor behind it from the camera, so the near side of every room is a low edge and the far side stands. A room nobody
 * has seen into is black until somebody does (sim roomSeen). It lies in the group in sim u, y up. why: code/2026-12-28-walls-cut-for-the-camera
 */
import * as THREE from 'three';
import { BARROW_DOORS, BARROW_ROOMS, BARROW_STAIRS, CELL, NICHES, TOMB_GOODS, doorShut, goodsTaken, nicheOpen, roomSeen, type BarrowRoom, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { MOOD, moodLitAll } from '../world/mood';
import type { FloorLamp, LitPlace } from './floor-light';
import { CUT, GLOW, Quads, SLAB, STONE, flame, layWalls } from './indoor-walls';

/** s a room takes to come out of the dark, a door to fall and to sink, a slab to fall over. */
const LIGHTS = 0.6, FALLS = 0.28, SINKS = 1.1, TOPPLES = 0.45;
const ROOMS = Object.keys(BARROW_ROOMS) as BarrowRoom[];
/** What a lamp gives to the floor plan. */
const LAMPLIGHT = { color: 0xffb070, k: 17 };
const clamp = (v: number): number => Math.max(0, Math.min(1, v));

/** The room a point is in, or nearest to. */
function roomAt(x: number, y: number): BarrowRoom {
  let best: BarrowRoom = 'chamber', d = Infinity;
  for (const r of ROOMS) { const [x0, y0, x1, y1] = BARROW_ROOMS[r], e = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1)); if (e < d) { d = e; best = r; } }
  return best;
}

interface Lit { of: BarrowRoom; stone: THREE.MeshStandardMaterial; slab: THREE.MeshStandardMaterial; glow: THREE.MeshBasicMaterial; dark: THREE.MeshBasicMaterial; cover: THREE.Mesh; k: number }

export class BarrowView {
  private readonly group = tag(new THREE.Group(), 'walls');
  private rooms: Lit[] = [];
  private slabs: { mesh: THREE.Mesh; k: number; face: number }[] = [];
  private doors: { mesh: THREE.Mesh; of: keyof typeof BARROW_DOORS; high: number; k: number }[] = [];
  private goods: THREE.Object3D | null = null;
  private readonly light = flame();
  private last = -1;
  private made = false;
  private readonly flames: { of: BarrowRoom; x: number; y: number }[] = [];
  /** The painted light of its lamps, in place of the floor plan's. */
  private readonly painted: THREE.Mesh[] = [];

  constructor(private readonly parent: THREE.Object3D) { this.group.name = 'barrow'; }

  private still(m: THREE.Mesh): THREE.Mesh { m.raycast = () => {}; m.receiveShadow = true; this.group.add(m); return m; }
  private box(wide: number, high: number, deep: number, mat: THREE.Material, x: number, y: number, up = 0): THREE.Mesh {
    const m = this.still(new THREE.Mesh(new THREE.BoxGeometry(wide, high, deep).translate(0, high / 2, 0), mat));
    m.position.set(x, up, y);
    return m;
  }
  /** Light lying on something, `size` u across. */
  private pool(mat: THREE.Material, size: number, x: number, up: number, y: number, flat: boolean): THREE.Mesh {
    const m = this.still(new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat));
    if (flat) m.rotation.x = -Math.PI / 2;
    m.position.set(x, up, y); m.renderOrder = 3; m.receiveShadow = false;
    return m;
  }

  private build(w: World): void {
    const def = w.def;
    const faces = new Map(ROOMS.map((r) => [r, new Quads()])), covers = new Map(ROOMS.map((r) => [r, new Quads()])), tops = new Quads();
    const high = layWalls(def, (x, y) => faces.get(roomAt(x, y))!, tops, (x, y) => covers.get(roomAt(x, y))!);
    this.still(new THREE.Mesh(tops.build(), new THREE.MeshBasicMaterial({ color: CUT }))).receiveShadow = false;

    for (const of of ROOMS) {
      const stone = new THREE.MeshStandardMaterial({ color: STONE, roughness: 1, vertexColors: true }), slab = new THREE.MeshStandardMaterial({ color: SLAB, roughness: 1 });
      const dark = new THREE.MeshBasicMaterial({ color: CUT, transparent: true, depthWrite: false }), glow = new THREE.MeshBasicMaterial({ color: 0xff9a4a, map: this.light, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      this.still(new THREE.Mesh(faces.get(of)!.build(), stone));
      const cover = this.still(new THREE.Mesh(covers.get(of)!.build(), dark)); cover.renderOrder = 5; cover.receiveShadow = false;
      this.rooms.push({ of, stone, slab, glow, dark, cover, k: roomSeen(w, of) ? 1 : 0 });
      // lamps along its far wall, and their light on it and on the floor
      const [x0, y0, x1] = BARROW_ROOMS[of], n = of === 'gallery' ? 4 : Math.max(1, Math.round((x1 - x0) / 10));
      for (let k = 0; k < n; k++) {
        const x = x0 + ((k + 0.5) / n) * (x1 - x0);
        // (none in a niche's mouth, and none where a passage goes on)
        if (NICHES.some((q) => Math.abs(q.x - x) < 1.6 && Math.abs(q.y - y0) < 2) || !high(Math.floor((x + def.w / 2) / CELL), Math.floor((y0 - 0.8 + def.h / 2) / CELL))) continue;
        this.box(0.35, 0.3, 0.35, slab, x, y0 + 0.2, 1.9);
        this.pool(glow, 1.1, x, 2.45, y0 + 0.42, false); this.flames.push({ of, x, y: y0 + 0.75 });
        this.painted.push(this.pool(glow, 5, x, 2.3, y0 + 0.08, false), this.pool(glow, 9, x, 0.08, y0 + 2.2, true));
      }
    }
    const lit = (r: BarrowRoom): Lit => this.rooms.find((q) => q.of === r)!;
    NICHES.forEach((q, k) => {
      const of = lit(q.hall ? 'hall' : 'gallery'), side = !q.hall ? 0 : q.x > 0 ? 1 : -1;
      const m = this.still(new THREE.Mesh(new THREE.BoxGeometry(side ? 0.3 : 2.1, 2.8, side ? 2.1 : 0.3).translate(0, 1.4, 0), of.slab));
      m.position.set(q.x - side * 0.85, 0, q.y + (side ? 0 : 0.85));
      this.slabs.push({ mesh: m, k: nicheOpen(w, k) ? 1 : 0, face: side });
    });
    for (const of of ['south', 'west'] as const) {
      const [x1, y1, x2, y2] = BARROW_DOORS[of], high = of === 'south' ? 1.7 : 3, m = this.box(Math.max(0.6, x2 - x1), high, Math.max(0.6, y2 - y1), lit('hall').slab, (x1 + x2) / 2, (y1 + y2) / 2);
      this.doors.push({ mesh: m, of, high, k: doorShut(w, of) ? 1 : 0 });
    }
    for (const m of def.markers) if (m.id.startsWith('pillar-')) this.box(2.1, 0.12, 2.1, lit('hall').slab, m.x, m.y).rotation.y = Math.PI / 4;
    const goods = new THREE.Group(), gold = new THREE.MeshStandardMaterial({ color: 0xd8a640, roughness: 0.5, metalness: 0.4 }), [gx, gy] = TOMB_GOODS;
    this.box(1.5, 0.7, 2.6, lit('tomb').slab, gx + 1, gy);
    for (const [x, y, s] of [[0.9, -0.6, 0.45], [1.2, 0.1, 0.35], [0.8, 0.6, 0.5]]) goods.add(new THREE.Mesh(new THREE.BoxGeometry(s, s, s), gold).translateX(gx + x).translateY(0.7 + s / 2).translateZ(gy + y));
    for (const m of goods.children) m.raycast = () => {};
    this.group.add(goods); this.goods = goods;
    const [sx, sy] = BARROW_STAIRS;
    for (let k = 0; k < 5; k++) this.box(0.8, 0.35 * (k + 1), 3, lit('last').slab, sx + 0.8 - k * 0.8, sy);
    const day = new THREE.MeshBasicMaterial({ color: 0x9fc4ff, map: this.light, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.pool(day, 7, sx, 1.9, sy, true); this.day = day;
    moodLitAll(this.group);
  }
  /** For the light on the floor plan (indoor-light.ts): the drawn place of the map's corner, and the lamps and shut doors, u from that corner. */
  corner(w: World): [number, number] { return [this.group.position.x - w.def.w / 2, this.group.position.z - w.def.h / 2]; }
  lit(w: World): LitPlace {
    const { w: wide, h: deep, terrain } = w.def;
    return { of: this, size: [wide, deep], solid: (x, y) => (terrain[Math.floor(y / CELL)]?.[Math.floor(x / CELL)] ?? '#') === '#', from: [-wide / 2, -deep / 2], corner: this.corner(w), lamps: () => this.lamps(w), shut: () => this.shutDoors(w) };
  }
  lamps(w: World): FloorLamp[] { return this.flames.flatMap((f) => { const k = this.rooms.find((r) => r.of === f.of)!.k; return k > 0 ? [{ x: f.x + w.def.w / 2, y: f.y + w.def.h / 2, r: 0.3, color: new THREE.Color(LAMPLIGHT.color).multiplyScalar(LAMPLIGHT.k * k) }] : []; }); }
  /** Each as its middle and half its size. */
  shutDoors(w: World): [number, number, number, number][] { return (['south', 'west'] as const).filter((d) => doorShut(w, d)).map((d) => { const [x1, y1, x2, y2] = BARROW_DOORS[d]; return [(x1 + x2 + w.def.w) / 2, (y1 + y2 + w.def.h) / 2, Math.max(0.3, (x2 - x1) / 2), Math.max(0.3, (y2 - y1) / 2)]; }); }
  private day: THREE.MeshBasicMaterial | null = null;

  sync(w: World, t: number, ground: (x: number, y: number) => THREE.Vector3): void {
    if (!this.made) { const g = ground(w.starts[0][0], w.starts[0][1]); this.group.position.set(g.x - w.starts[0][0], g.y, g.z - w.starts[0][1]); this.build(w); this.made = true; }
    if (!this.group.parent) this.parent.add(this.group);
    // (a step back or a long gap in the clock is a start from elsewhere: all of it is there at once)
    const gap = t - this.last, dt = this.last < 0 || gap < -0.5 || gap > 1 ? 1e3 : Math.max(0, gap);
    this.last = t;
    const go = (k: number, on: boolean, up: number, down = up): number => clamp(k + (on ? dt / up : -dt / down));
    this.rooms.forEach((r) => {
      r.k = go(r.k, roomSeen(w, r.of), LIGHTS, 0.05);
      r.stone.color.setHex(STONE).multiplyScalar(r.k); r.slab.color.setHex(SLAB).multiplyScalar(r.k); r.slab.emissive.copy(r.slab.color).multiplyScalar(GLOW); r.stone.emissive.copy(r.stone.color).multiplyScalar(GLOW * 0.4); r.dark.opacity = 1 - r.k; r.cover.visible = r.k < 1;
      r.glow.opacity = r.k * (0.3 + 0.03 * Math.sin(t * 7 + r.of.length) + 0.02 * Math.sin(t * 17.3));
    });
    for (const m of this.painted) m.visible = MOOD.name !== 'lamplit';
    if (this.day) this.day.opacity = 0.35 * this.rooms[4].k;
    this.slabs.forEach((s, k) => {
      s.k = go(s.k, nicheOpen(w, k), TOPPLES, 0.01);
      const a = s.k * s.k * (Math.PI / 2 - 0.07); s.mesh.rotation.set(s.face ? 0 : a, 0, s.face * a); s.mesh.position.y = 0.02 + 0.1 * s.k;
    });
    for (const d of this.doors) {
      d.k = go(d.k, doorShut(w, d.of), FALLS, SINKS);
      // it falls from the dark overhead, and sinks into the floor
      const shut = doorShut(w, d.of);
      d.mesh.visible = d.k > 0; d.mesh.position.y = shut ? 6 * (1 - d.k * d.k) : -(d.high + 0.1) * (1 - d.k);
    }
    if (this.goods) this.goods.visible = !goodsTaken(w);
  }

  hide(): void { this.group.removeFromParent(); this.last = -1; }
  dispose(): void {
    this.hide(); this.light.dispose();
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
  }
}

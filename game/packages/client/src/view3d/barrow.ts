/**
 * The barrow in plain blocks (sim barrow.ts): its walls, laid from the room's own rock, and what moves in it. A wall is as tall as it can be
 * without hiding the floor behind it from the camera, so the near side of every room is a low edge and the far side stands. A room nobody
 * has been in is black until somebody comes in. It lies in the group in sim u, y up. why: code/2026-12-28-walls-cut-for-the-camera
 */
import * as THREE from 'three';
import { BARROW_DOORS, BARROW_ROOMS, BARROW_STAIRS, CELL, NICHES, TOMB_GOODS, doorShut, goodsTaken, nicheOpen, roomSeen, type BarrowRoom, type RoomDef, type World } from '@wizard-sim/sim';
import { tag } from '../census';

/** u: a wall's full height and its least; how much of its height a wall may have for each u it stands south of a floor; a pillar's height. */
const TALL = 3.6, LOW = 1, RISE = 0.95, PILLAR = 2.4;
/** Cells of a wall's top that show as stone, from the floor outward. */
const RIM = 2;
/** Share of its own colour that stone gives off, so that no side of it is black in a lit room. */
const GLOW = 0.12;
/** Cells to each side that a wall's height is evened out over. */
const EVEN = 2;
/** The blocks a wall is laid of, u long and high, and the cut top of the rock. */
const BLOCK = { long: 2, high: 0.9 }, CUT = 0x141218, STONE = 0x8d8478, SLAB = 0xb0a48f;
/** s a room takes to come out of the dark, a door to fall and to sink, a slab to fall over. */
const LIGHTS = 0.6, FALLS = 0.28, SINKS = 1.1, TOPPLES = 0.45;
const ROOMS = Object.keys(BARROW_ROOMS) as BarrowRoom[];
const clamp = (v: number): number => Math.max(0, Math.min(1, v));

/** The rock's height at every cell, 0 on floor. */
export function wallHeights(def: RoomDef): Float32Array {
  const rows = def.terrain, gw = rows[0].length, out = new Float32Array(rows.length * gw), pillars = def.markers.filter((m) => m.id.startsWith('pillar-'));
  for (let cx = 0; cx < gw; cx++) {
    let off = Infinity;   // u of rock north of here before the next floor
    for (let cy = 0; cy < rows.length; cy++) {
      if (rows[cy][cx] !== '#') { off = 0; continue; }
      const x = (cx + 0.5) * CELL - def.w / 2, y = (cy + 0.5) * CELL - def.h / 2;
      out[cy * gw + cx] = pillars.some((m) => Math.abs(m.x - x) < 2 && Math.abs(m.y - y) < 2) ? PILLAR : off < 1.5 ? LOW : Math.min(TALL, Math.max(LOW, off * RISE));
      off += CELL;
    }
  }
  // each as low as the lowest of its neighbours to the east and west, so that a cut corner steps down evenly and never hides more
  const low = out.slice();
  for (let cy = 0; cy < rows.length; cy++) for (let cx = 0; cx < gw; cx++) for (let d = -EVEN; d <= EVEN; d++) { const q = out[cy * gw + cx + d], at = cy * gw + cx; if (cx + d >= 0 && cx + d < gw && q > 0 && q !== PILLAR && low[at] !== PILLAR) low[at] = low[at] && Math.min(low[at], q); }
  return low;
}

/** The room a point is in, or nearest to. */
function roomAt(x: number, y: number): BarrowRoom {
  let best: BarrowRoom = 'chamber', d = Infinity;
  for (const r of ROOMS) { const [x0, y0, x1, y1] = BARROW_ROOMS[r], e = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1)); if (e < d) { d = e; best = r; } }
  return best;
}

/** Quads with a normal and a colour each, gathered into one geometry. */
class Quads {
  readonly pos: number[] = []; readonly nor: number[] = []; readonly col: number[] = []; readonly index: number[] = [];
  add(p: readonly (readonly [number, number, number])[], n: readonly [number, number, number], shade: number): void {
    const at = this.pos.length / 3;
    for (const v of p) { this.pos.push(...v); this.nor.push(...n); this.col.push(shade, shade, shade); }
    this.index.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  build(): THREE.BufferGeometry {
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
      .setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)).setIndex(this.index);
  }
}
const hash = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

const flame = (): THREE.CanvasTexture => {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = 64;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.42)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
};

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

  constructor(private readonly parent: THREE.Object3D) { this.group.name = 'barrow'; }

  private still(m: THREE.Mesh): THREE.Mesh { m.raycast = () => {}; m.receiveShadow = true; this.group.add(m); return m; }
  private box(wide: number, high: number, deep: number, mat: THREE.Material, x: number, y: number, up = 0): THREE.Mesh {
    const m = this.still(new THREE.Mesh(new THREE.BoxGeometry(wide, high, deep).translate(0, high / 2, 0), mat));
    m.position.set(x, up, y);
    return m;
  }
  /** Light lying on something, `size` u across. */
  private pool(mat: THREE.Material, size: number, x: number, up: number, y: number, flat: boolean): void {
    const m = this.still(new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat));
    if (flat) m.rotation.x = -Math.PI / 2;
    m.position.set(x, up, y); m.renderOrder = 3; m.receiveShadow = false;
  }

  private build(w: World): void {
    const def = w.def, rows = def.terrain, gw = rows[0].length, gh = rows.length, h = wallHeights(def), high = (cx: number, cy: number): number => (cx < 0 || cy < 0 || cx >= gw || cy >= gh ? TALL : h[cy * gw + cx]);
    const faces = new Map(ROOMS.map((r) => [r, new Quads()])), covers = new Map(ROOMS.map((r) => [r, new Quads()])), tops = new Quads();
    const X = (cx: number): number => cx * CELL - def.w / 2, Y = (cy: number): number => cy * CELL - def.h / 2;
    /** One upright strip of wall from `lo` to `hi`, in courses of blocks: `u` is how far along the wall it is. */
    const strip = (q: Quads, a: [number, number], b: [number, number], n: [number, number, number], lo: number, hi: number, u: number): void => {
      for (let c = Math.floor(lo / BLOCK.high); c * BLOCK.high < hi - 1e-3; c++) {
        const y0 = Math.max(lo, c * BLOCK.high), y1 = Math.min(hi, (c + 1) * BLOCK.high), along = (u + (c % 2 ? BLOCK.long / 2 : 0)) / BLOCK.long, block = Math.floor(along), shade = 0.72 + 0.4 * hash(block + a[1] * 0.01, c);
        // a dark joint under each course, and one at a block's end
        const joint = along - block < CELL / BLOCK.long - 1e-3;
        q.add([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y0 + 0.07, b[1]], [a[0], y0 + 0.07, a[1]]], n, 0.3);
        q.add([[a[0], y0 + 0.07, a[1]], [b[0], y0 + 0.07, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], n, shade);
        if (joint) { const e = 0.14, m: [number, number] = [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e], o = 0.004; q.add([[a[0] + n[0] * o, y0, a[1] + n[2] * o], [m[0] + n[0] * o, y0, m[1] + n[2] * o], [m[0] + n[0] * o, y1, m[1] + n[2] * o], [a[0] + n[0] * o, y1, a[1] + n[2] * o]], n, 0.3); }
      }
    };
    const floorNear = (cx: number, cy: number): boolean => { for (let dy = -RIM; dy <= RIM; dy++) for (let dx = -RIM; dx <= RIM; dx++) if (!high(cx + dx, cy + dy)) return true; return false; };
    for (let cy = 0; cy < gh; cy++) for (let cx = 0; cx < gw; cx++) {
      const own = high(cx, cy), x0 = X(cx), x1 = X(cx + 1), y0 = Y(cy), y1 = Y(cy + 1);
      if (!own) {
        const q = covers.get(roomAt((x0 + x1) / 2, (y0 + y1) / 2))!;
        q.add([[x0, 0.06, y1], [x1, 0.06, y1], [x1, 0.06, y0], [x0, 0.06, y0]], [0, 1, 0], 1);
        continue;
      }
      // (the top of a wall is stone as far as a wall is thick, and the rock behind it black)
      const mid = [(x0 + x1) / 2, (y0 + y1) / 2] as const, rim = own === PILLAR || floorNear(cx, cy);
      (rim ? faces.get(roomAt(...mid))! : tops).add([[x0, own, y1], [x1, own, y1], [x1, own, y0], [x0, own, y0]], [0, 1, 0], rim ? 0.62 : 1);
      // the sides that stand over what is beside them; those over other rock are cut too, and black
      for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
        const by = high(cx + dx, cy + dy);
        if (by >= own) continue;
        const a: [number, number] = dy > 0 ? [x0, y1] : dy < 0 ? [x1, y0] : dx > 0 ? [x1, y1] : [x0, y0], b: [number, number] = dy > 0 ? [x1, y1] : dy < 0 ? [x0, y0] : dx > 0 ? [x1, y0] : [x0, y1];
        if (by > 0) { (rim ? faces.get(roomAt(...mid))! : tops).add([[a[0], by, a[1]], [b[0], by, b[1]], [b[0], own, b[1]], [a[0], own, a[1]]], [dx, 0, dy], rim ? 0.5 : 1); continue; }
        strip(faces.get(roomAt((x0 + x1) / 2 + dx * CELL, (y0 + y1) / 2 + dy * CELL))!, a, b, [dx, 0, dy], 0, own, dy ? x0 : y0);
      }
    }
    // the rock goes on past the map's edge
    const e = 60, w2 = def.w / 2, h2 = def.h / 2;
    for (const [x0, y0, x1, y1] of [[-w2 - e, -h2 - e, w2 + e, -h2], [-w2 - e, h2, w2 + e, h2 + e], [-w2 - e, -h2, -w2, h2], [w2, -h2, w2 + e, h2]]) tops.add([[x0, TALL, y1], [x1, TALL, y1], [x1, TALL, y0], [x0, TALL, y0]], [0, 1, 0], 1);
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
        this.pool(glow, 1.1, x, 2.45, y0 + 0.42, false); this.pool(glow, 5, x, 2.3, y0 + 0.08, false); this.pool(glow, 9, x, 0.08, y0 + 2.2, true);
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
  }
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

/**
 * A mine that falls in (sim mine.ts), in plain blocks on top of the floors and walls of view3d/set-piece.ts: the timber frames that hold its roof, what blocks the ways and how much of it is left, the next
 * stretch to fall (marked on the floor, and with dust and shaking frames once it cracks), what has fallen, and the daylight at the end. Laid once from the fight's data; the rest is read from the world each frame.
 * why: design/2027-01-02-a-mine-that-falls-in-behind-you
 */
import * as THREE from 'three';
import { PLACES, inRooms, mineBlock, mineNow, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { GLOW } from './indoor-walls';
import { plate } from './set-piece';

type Ground = (x: number, y: number, out?: THREE.Vector3) => THREE.Vector3;
/** u: how high a frame is, how thick its timber, and how far its beam reaches from either wall; how high the rubble lies; from how high the roof falls, and s it takes. */
const HIGH = 2.7, BEAM = 0.3, STUB = 0.9, HEAP = 1.5, ABOVE = 9, FALLS = 0.5;
/** Grains of dust in the air at once, rocks to a square u of what has fallen, and s the dust hangs after a fall. */
const DUST = 260, ROCKS = 0.95, HANGS = 2.2;
const hash = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const AMBER = new THREE.Color('#ffa200'), RED = new THREE.Color('#ff3a20'), GOLD = new THREE.Color('#ffd76a');

interface Frame { x: number; group: THREE.Group }
interface Stretch { x1: number; x2: number; floor: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; rooms: [x1: number, y1: number, x2: number, y2: number][]; from: number; to: number; edge: THREE.MeshBasicMaterial }
interface Heap { parts: { mesh: THREE.Mesh; at: THREE.Vector3; goes: number }[]; sign: THREE.Sprite }

export class MineView {
  private readonly group = tag(new THREE.Group(), 'buildings');
  private frames: Frame[] = []; private stretches: Stretch[] = []; private heaps: Heap[] = [];
  private rocks: THREE.InstancedMesh | null = null; private lie: { at: THREE.Vector3; turn: THREE.Quaternion; size: THREE.Vector3; late: number }[] = [];
  private dust: THREE.InstancedMesh | null = null;
  private held: THREE.Sprite | null = null;
  private settled = -1; private readonly at = new THREE.Vector3();
  private fight: unknown = null; private loaded = -1;
  private readonly o = new THREE.Object3D();

  constructor(private readonly parent: THREE.Object3D) { this.group.name = 'mine'; }

  private paint(color: string, more: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial { return new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true, emissive: color, emissiveIntensity: GLOW, ...more }); }
  private mesh(to: THREE.Object3D, g: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh { const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.raycast = () => {}; to.add(m); return m; }

  private build(w: World, ground: Ground): void {
    const f = w.mine!.fight, way = f.mine!, rooms = f.rooms!, [px, py] = PLACES[f.place], wood = this.paint('#5d4d40'), old = this.paint('#4b3f36'), pile = this.paint('#c08f4e'), piled = this.paint('#a87a3e');
    const spans = (x: number): [number, number][] => { // (where the floor is along x, from north to south)
      const ys = [...new Set(rooms.flatMap((r) => [r.from[1], r.to[1]]))].sort((a, b) => a - b), out: [number, number][] = [];
      for (let k = 0; k + 1 < ys.length; k++) if (inRooms(rooms, x, (ys[k] + ys[k + 1]) / 2)) { const last = out[out.length - 1]; if (last && last[1] === ys[k]) last[1] = ys[k + 1]; else out.push([ys[k], ys[k + 1]]); }
      return out;
    };
    // the frames: one at the far end of each stretch, and one half way
    let x1 = way.from;
    for (const [x2] of way.sections) {
      for (const x of [(x1 + x2) / 2, x2 - 0.2]) for (const [a, b] of spans(x)) {
        if (![-0.8, 0.8].every((d) => spans(x + d).some((s) => s[0] === a && s[1] === b))) continue; // (none where a way turns off or a wall runs along it)
        if (way.blocks.some(({ at }) => x > at[0] - 0.5 && x < at[2] + 0.5 && at[1] < b && at[3] > a)) continue;
        const group = new THREE.Group(), g = ground(px + x, py + (a + b) / 2), long = b - a - 0.5; group.position.copy(g); this.group.add(group);
        // (the beam is cut off over the floor, where it would hide who fights under it)
        for (const s of [-1, 1]) { this.mesh(group, new THREE.BoxGeometry(BEAM, HIGH, BEAM), wood).position.set(0, HIGH / 2, (s * long) / 2); this.mesh(group, new THREE.BoxGeometry(BEAM, BEAM, STUB), old).position.set(0, HIGH, s * (long / 2 + 0.25 - STUB / 2)); }
        this.frames.push({ x, group });
      }
      x1 = x2;
    }
    // what will have fallen, and the floor it falls on
    x1 = way.from;
    const turn = new THREE.Euler();
    for (const [x2] of way.sections) {
      const pos: number[] = [], index: number[] = [], own: Stretch['rooms'] = [], from = this.lie.length;
      for (const r of rooms) { const a = Math.max(x1, r.from[0]), b = Math.min(x2, r.to[0]); if (b > a) own.push([a, r.from[1], b, r.to[1]]); }
      for (let x = x1; x < x2 - 1e-6; x += 0.5) for (const [a, b] of spans(x + 0.25)) {
        const q = pos.length / 3; for (const [u, v] of [[x, a], [x + 0.5, a], [x + 0.5, b], [x, b]]) { const g = ground(px + u, py + v); pos.push(g.x, g.y + 0.09, g.z); } index.push(q, q + 2, q + 1, q, q + 3, q + 2);
        for (let n = 0; n < (b - a) * 0.5 * ROCKS; n++) {
          const h = (k: number): number => hash(x * 3.1 + n * 7.7 + a, k), s = 0.75 + 1.05 * h(1), at = ground(px + x + 0.5 * h(2), py + a + 0.3 + (b - a - 0.6) * h(3));
          at.y += s * 0.25 + (HEAP - 0.5) * h(4) * 0.6; turn.set(h(5) * 6, h(6) * 6, h(7) * 6);
          this.lie.push({ at, turn: new THREE.Quaternion().setFromEuler(turn), size: new THREE.Vector3(s, s * (0.6 + 0.4 * h(8)), s * (0.7 + 0.4 * h(9))), late: 0.35 * h(10) });
        }
      }
      const floor = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setIndex(index), new THREE.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0, depthWrite: false }));
      floor.renderOrder = 2; floor.raycast = () => {}; floor.visible = false; this.group.add(floor);
      const edge = new THREE.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0.85, depthWrite: false }); // (a bright line to where it will fall)
      for (const [a, b] of spans(x2 - 0.2)) { const line = new THREE.Mesh(new THREE.PlaneGeometry(0.22, b - a).rotateX(-Math.PI / 2), edge), g = ground(px + x2 - 0.15, py + (a + b) / 2); line.position.set(g.x, g.y + 0.11, g.z); line.renderOrder = 3; line.raycast = () => {}; floor.add(line); }
      this.stretches.push({ x1, x2, floor, rooms: own, from, to: this.lie.length, edge }); x1 = x2;
    }
    const stone = this.paint('#ffffff'); stone.emissive.set('#23262c');
    this.rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.62), stone, this.lie.length);
    const c = new THREE.Color();
    this.lie.forEach((_, k) => this.rocks!.setColorAt(k, c.set('#4a4e57').multiplyScalar(0.72 + 0.5 * hash(k, 3))));
    this.rocks.castShadow = this.rocks.receiveShadow = true; this.rocks.frustumCulled = false; this.rocks.raycast = () => {}; this.group.add(this.rocks);
    this.dust = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.05), new THREE.MeshBasicMaterial({ color: '#9c8560', transparent: true, opacity: 0.6 }), DUST);
    this.dust.frustumCulled = false; this.dust.raycast = () => {}; this.dust.count = 0; this.group.add(this.dust);

    // what blocks the ways
    const grey = ['#8b847c', '#79726b', '#9a9289'].map((q) => this.paint(q));
    for (const { kind, at: [a, n, b, s] } of way.blocks) {
      const parts: Heap['parts'] = [], put = (g: THREE.BufferGeometry, mat: THREE.Material, x: number, up: number, y: number, goes: number, turn: [number, number, number]): void => { const m = this.mesh(this.group, g, mat), at = ground(px + x, py + y); at.y += up; m.position.copy(at); m.rotation.set(...turn); parts.push({ mesh: m, at, goes }); };
      if (kind === 'rocks') {
        for (let x = a + 0.45, i = 0; x < b; x += 0.95) for (let y = n + 0.4; y < s - 0.1; y += 0.95, i++) {
          const q = hash(x + 9, y), r = 0.62 + 0.3 * q, mid = 1 - Math.abs((x - (a + b) / 2) / (b - a)) * 1.3;
          put(new THREE.DodecahedronGeometry(r), grey[i % 3], x + 0.2 * (q - 0.5), r * 0.5 + 0.2, y, hash(i, 5), [q * 6, q * 9, q * 4]);
          if (mid > 0.5) put(new THREE.DodecahedronGeometry(r * 0.85), grey[(i + 1) % 3], x, r * 1.1 + 0.75 * mid, y + 0.3 * (q - 0.5), hash(i, 6) * 0.7, [q * 4, q * 5, q * 7]);
        }
      } else for (let i = 0; i < 13; i++) {
        const q = hash(i, a), long = (s - n) * (0.75 + 0.3 * q), x = a + 0.3 + ((b - a - 0.6) * ((i * 5) % 13)) / 12;
        put(new THREE.BoxGeometry(0.3, 0.3, long), i % 2 ? pile : piled, x, 0.35 + 1.5 * hash(i, 2), (n + s) / 2, hash(i, 8), [(q - 0.5) * 1.1, (hash(i, 4) - 0.5) * 1.5, 0]);
      }
      const sign = plate(kind === 'rocks' ? 'Break through' : 'Burns fast, but the roof falls sooner'), g = ground(px + (a + b) / 2, py + n); sign.position.set(g.x, g.y + 3.5, g.z); this.group.add(sign);
      this.heaps.push({ parts, sign });
    }

    // the daylight, stronger towards the end
    const end = Math.max(...rooms.map((r) => r.to[0])), last = rooms.find((r) => r.to[0] === end)!, day = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0.5), light = new Float32Array(16);
    for (let k = 0; k < 4; k++) light.set([1, 0.93, 0.76, day.getAttribute('position').getX(k) > 0.5 ? 0.95 : 0.12], k * 4);
    day.setAttribute('color', new THREE.BufferAttribute(light, 4));
    const shine = new THREE.Mesh(day, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })), g = ground(px + last.from[0], py + last.from[1]);
    shine.position.set(g.x, g.y + 0.12, g.z); shine.scale.set(end - last.from[0], 1, last.to[1] - last.from[1]); shine.renderOrder = 2; shine.raycast = () => {}; this.group.add(shine);
    const out = plate('Way out'), o = ground(px + way.out + 2.5, py + last.from[1]); out.position.set(o.x, o.y + 3.4, o.z); this.group.add(out);
    this.held = plate('Your wall holds it'); this.held.visible = false; this.group.add(this.held);
  }

  private clear(): void {
    this.group.traverse((m) => {
      if (m instanceof THREE.Sprite) { m.material.map?.dispose(); m.material.dispose(); }
      if (m instanceof THREE.Mesh) { if (m instanceof THREE.InstancedMesh) m.dispose(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    });
    this.group.clear(); this.frames = []; this.stretches = []; this.heaps = []; this.lie = []; this.rocks = this.dust = null; this.held = null; this.settled = -1;
  }

  /** `now`: s of the world. `loadedAt`: of the land it stands on, for it is laid on that ground. */
  sync(w: World, now: number, ground: Ground, loadedAt: number): void {
    if (!w.mine) return this.hide();
    const f = w.mine.fight, [px, py] = PLACES[f.place];
    if (this.fight !== f || this.loaded !== loadedAt) { this.clear(); this.build(w, ground); this.fight = f; this.loaded = loadedAt; }
    if (!this.group.parent) this.parent.add(this.group);
    const q = mineNow(w)!, cracks = !!q.next?.cracks, held = q.next?.held ?? 0, o = this.o, rocks = this.rocks!;

    // (a rock that lies is left alone: only the newest fall moves)
    const moves = q.since < FALLS + 0.5, whole = this.settled !== q.fallen;
    this.stretches.forEach((s, k) => {
      const next = k === q.fallen;
      s.floor.visible = next;
      if (next) { const c = s.floor.material; c.color.copy(held ? GOLD : cracks ? RED : AMBER); c.opacity = held ? 0.3 : cracks ? 0.24 + 0.14 * Math.sin(now * 11) : 0.27 + 0.07 * Math.sin(now * 2.5); s.edge.color.copy(c.color); }
      if (k >= q.fallen || !(whole || (moves && k === q.fallen - 1))) return;
      const since = k === q.fallen - 1 ? q.since : 99;
      for (let i = s.from; i < s.to; i++) {
        const r = this.lie[i], t = Math.max(0, Math.min(1, (since - r.late) / FALLS));
        o.position.copy(r.at); o.position.y += ABOVE * (1 - t * t); o.quaternion.copy(r.turn); o.scale.copy(r.size); o.updateMatrix(); rocks.setMatrixAt(i, o.matrix);
      }
    });
    if (whole || moves) { rocks.count = q.fallen ? this.stretches[q.fallen - 1].to : 0; rocks.instanceMatrix.needsUpdate = true; }
    this.settled = moves ? -1 : q.fallen;

    const [x1, x2] = q.next ? [q.to, q.next.to] : [0, 0];
    for (const { x, group } of this.frames) {
      const shakes = cracks && !held && x > x1 && x < x2;
      group.visible = x > q.to;
      group.rotation.set(0, 0, shakes ? 0.05 * Math.sin(now * 46 + x) : 0);
    }
    this.heaps.forEach(({ parts, sign }, k) => {
      const { whole, hit } = mineBlock(w, k), jolt = hit < 0.25 ? (1 - hit / 0.25) * 0.1 : 0;
      sign.visible = whole > 0;
      // (from the top down, and some of it stands until the last)
      for (const p of parts) { p.mesh.visible = whole > 0 && p.goes * 0.85 <= whole; p.mesh.position.set(p.at.x + jolt * Math.sin(now * 70 + p.goes * 20), p.at.y, p.at.z); }
    });
    const sign = this.held!; sign.visible = held > 0;
    if (held) { const r = this.stretches[q.fallen].rooms[0], g = ground(px + (x1 + x2) / 2, py + (r[1] + r[3]) / 2, this.at); sign.position.set(g.x, g.y + 4, g.z); }
    this.drift(q, now, ground, px, py);
  }

  /** Dust from the roof over the next stretch: a little before it cracks, a lot then; and a cloud where the last one fell. */
  private drift(q: NonNullable<ReturnType<typeof mineNow>>, now: number, ground: Ground, px: number, py: number): void {
    const dust = this.dust!, o = this.o, next = this.stretches[q.fallen], last = this.stretches[q.fallen - 1];
    let n = 0;
    o.quaternion.identity();
    const some = (s: Stretch, many: number, put: (k: number, x: number, y: number) => void): void => {
      const all = s.rooms.reduce((a, r) => a + (r[2] - r[0]) * (r[3] - r[1]), 0);
      for (const r of s.rooms) for (let k = 0, m = Math.round((many * (r[2] - r[0]) * (r[3] - r[1])) / all); k < m && n < DUST; k++) put(k, r[0], r[1]), n++;
    };
    if (next && q.next) {
      const { cracks, held } = q.next, many = cracks ? (held ? 50 : 150) : 22;
      some(next, many, (k, rx, ry) => {
        const r = next.rooms.find((v) => v[0] === rx && v[1] === ry)!, t = now * (0.7 + 0.5 * hash(k, rx)) + hash(k, ry), turn = Math.floor(t), g = ground(px + r[0] + (r[2] - r[0]) * hash(k + turn * 3.3, 1 + rx), py + r[1] + (r[3] - r[1]) * hash(k + turn * 1.7, 2 + ry), this.at);
        o.position.set(g.x, g.y + HIGH * (1 - (t - turn) ** 2), g.z); o.scale.setScalar((cracks ? 1 : 0.7) * (0.7 + 1.5 * hash(k, 9))); o.updateMatrix(); dust.setMatrixAt(n, o.matrix);
      });
    }
    if (last && q.since < HANGS) some(last, 110, (k, rx, ry) => {
      const r = last.rooms.find((v) => v[0] === rx && v[1] === ry)!, t = q.since / HANGS, g = ground(px + r[0] + (r[2] - r[0] + 3 * t) * hash(k, 11 + rx), py + r[1] + (r[3] - r[1]) * hash(k, 12 + ry), this.at);
      o.position.set(g.x, g.y + 0.5 + 3 * Math.sqrt(t) * hash(k, 13), g.z); o.scale.setScalar((1 - t) * (1.2 + 2 * hash(k, 14))); o.updateMatrix(); dust.setMatrixAt(n, o.matrix);
    });
    dust.count = n; dust.instanceMatrix.needsUpdate = true;
  }

  hide(): void { if (!this.fight) return; this.group.removeFromParent(); this.clear(); this.fight = null; }
}

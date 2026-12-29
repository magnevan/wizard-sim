/**
 * What the white stag's story has left on the lamps' land for whoever looks: the board over the inn door with two empty hooks on it, where its
 * antlers hung for a night (a coat hangs there once it's over), and on a flat stone by the way into the old ring a stag cut long ago,
 * whose antlers somebody has scratched off. why: design/2026-12-29-the-lamps
 */
import * as THREE from 'three';
import { markerOf, taleEnded, type RoomDef, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { groundSheet, layOver } from './ground-sheet';
import { moodLitAll } from '../world/mood';
import { pieceAlone, type Inst, type KitData } from '../world/kit-render';

/** From the inn's middle, u: to the right as one faces its front, out to its upper wall, and up to the board's middle. */
const BOARD = { right: -2.65, out: 4.75, up: 4.72, wide: 2.2, high: 0.55 };
/** The carved stone, a slab of the kit's: × its own size, how far it is turned, how far from a standing stone, and the least u from the road and from other things. */
const SLAB = { p: 'dress.kerb-chipped', wide: 1, deep: 1.55, turned: 0.14, from: [4.6, 5.6, 6.8], road: 3.4, clear: 2.6, sunk: 0.13, shade: 6.6 };
/** The carving: the u of stone it covers, how fine it is laid on, and u it stands off the stone. */
const CUT = { wide: 3.3, deep: 2.2, across: 26, along: 18, off: 0.02 };

function painted(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
/** The stag as people cut it: a few deep lines, pale where the stone is worn; its antlers under a heap of rough strokes. */
const stagCut = (): THREE.CanvasTexture => painted(720, 480, (g) => {
  g.scale(2.8, 1.43);
  g.lineCap = g.lineJoin = 'round';
  const line = (p: readonly (readonly [number, number])[], wide: number): void => {
    for (const [col, off, by] of [['rgba(22,19,27,0.92)', 0, 1], ['rgba(186,174,162,0.6)', 2.6, 0.34]] as const) {
      g.strokeStyle = col; g.lineWidth = wide * by; g.beginPath();
      p.forEach(([x, y], n) => { if (!n) g.moveTo(x + off, y + off); else { const [a, b] = p[n - 1]; g.quadraticCurveTo(a + off, b + off, (a + x) / 2 + off, (b + y) / 2 + off); if (n === p.length - 1) g.lineTo(x + off, y + off); } }); g.stroke();
    }
  };
  line([[44, 212], [70, 192], [120, 196], [160, 190], [184, 158], [196, 128]], 13);            // back and neck
  line([[196, 128], [212, 126], [234, 142], [230, 150], [208, 152], [200, 176], [188, 218]], 12); // head and breast
  line([[188, 218], [150, 236], [100, 234], [62, 240], [44, 212]], 12);                          // belly and rump
  for (const [x, y, k, l] of [[62, 238, 50, 318], [84, 236, 88, 316], [164, 232, 158, 318], [184, 222, 196, 314]]) line([[x, y], [(x + k) / 2 + 5, (y + l) / 2], [k, l]], 11);
  // what is left of the antlers
  line([[196, 124], [186, 92], [160, 62], [128, 48]], 8); line([[206, 122], [214, 86], [226, 56], [222, 24]], 8); line([[182, 88], [152, 88]], 7); line([[214, 84], [240, 70]], 7); line([[166, 66], [166, 34]], 7);
  let s = 7; const r = (): number => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let n = 0; n < 34; n++) {
    const x = 122 + r() * 116, y = 22 + r() * 88, a = -0.75 + (r() - 0.5) * 0.7 + (n % 5 === 0 ? 1.5 : 0), l = 16 + r() * 34, dx = Math.cos(a) * l, dy = Math.sin(a) * l;
    g.lineWidth = 2 + r() * 3.4; g.strokeStyle = r() < 0.3 ? 'rgba(40,36,44,0.85)' : `rgba(${206 + r() * 40 | 0},${200 + r() * 36 | 0},${190 + r() * 30 | 0},0.9)`;
    g.beginPath(); g.moveTo(x - dx / 2, y - dy / 2); g.lineTo(x + dx / 2, y + dy / 2); g.stroke();
  }
});
/** The earth round the slab's foot, trodden and in its shade: an uneven rim that ends in the grass. */
const footShade = (): THREE.CanvasTexture => painted(128, 128, (g) => {
  g.translate(64, 64); g.rotate(-SLAB.turned);
  for (let n = 0; n < 70; n++) {
    const a = n * 2.4, k = 0.72 + 0.28 * Math.sin(n * 7.3), x = Math.cos(a) * 40 * k, y = Math.sin(a) * 25 * k, q = 7 + (n % 5) * 1.6, f = g.createRadialGradient(x, y, 0, x, y, q);
    f.addColorStop(0, 'rgba(30,24,18,0.3)'); f.addColorStop(1, 'rgba(30,24,18,0)'); g.fillStyle = f; g.fillRect(x - q, y - q, 2 * q, 2 * q);
  }
  g.fillStyle = 'rgba(26,22,20,0.7)'; g.beginPath(); g.ellipse(0, 0, 38, 22, 0, 0, Math.PI * 2); g.fill();
});
/** The board's boards, darker with weather but for where the antlers kept the rain off. */
const boardArt = (): THREE.CanvasTexture => painted(256, 72, (g) => {
  g.fillStyle = '#7f6b55'; g.fillRect(0, 0, 256, 72);
  for (let n = 0; n < 60; n++) { g.fillStyle = `rgba(${n % 2 ? '30,20,14' : '150,118,84'},0.16)`; g.fillRect(0, (n * 37) % 72, 256, 1 + (n % 3)); }
  g.fillStyle = 'rgba(20,14,10,0.75)'; g.fillRect(0, 35, 256, 3);
});
/** A coat on a hook, u, its collar at the top: wide at the shoulders and hanging in folds, darker in each, buttoned down the front. */
function coat(): THREE.Object3D {
  const g = new THREE.Group(), cloth = new THREE.MeshStandardMaterial({ color: 0x5d6b40, roughness: 0.95, side: THREE.DoubleSide, vertexColors: true }), trim = new THREE.MeshStandardMaterial({ color: 0x3a3426, roughness: 1 }), brass = new THREE.MeshStandardMaterial({ color: 0xb8914a, roughness: 0.6 });
  /** Turned round, squeezed flat and laid in `folds` folds that deepen toward its hem. */
  const hang = (at: readonly (readonly [number, number])[], folds: number, flat: number, deep: number): THREE.Mesh => {
    const geo = new THREE.LatheGeometry(at.map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 48), p = geo.attributes.position, long = at[at.length - 1][1], col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), down = y / long, f = Math.sin(a * folds + 0.9 * Math.sin(a * 2 + 1)), k = 1 + deep * f * down * down;
      p.setXYZ(i, x * k, y, z * k * flat); const c = (0.72 + 0.34 * f * down) * (0.82 + 0.18 * (1 - down)) + 0.12; col.set([c, c, c], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
    return new THREE.Mesh(geo, cloth);
  };
  g.add(hang([[0.12, 0], [0.24, -0.07], [0.37, -0.17], [0.39, -0.32], [0.33, -0.62], [0.37, -0.95], [0.46, -1.42]], 7, 0.5, 0.2));
  for (const s of [-1, 1]) {
    const arm = hang([[0.03, 0.02], [0.1, -0.02], [0.12, -0.14], [0.11, -0.5], [0.14, -0.98]], 4, 0.85, 0.12), cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.15, 0.12, 12, 1, true), trim);
    cuff.position.y = -0.94; arm.add(cuff); arm.position.set(s * 0.33, -0.15, 0.04); arm.rotation.set(-0.06, 0, s * 0.13); g.add(arm);
  }
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.19, 0.13, 14, 1, true, 0.35, Math.PI * 2 - 0.7), trim); (collar.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide; collar.scale.z = 0.7; collar.position.y = 0.02; g.add(collar);
  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.24, 0.03), trim); seam.position.set(0, -0.76, 0.205); seam.rotation.x = -0.02; g.add(seam);
  for (const y of [-0.3, -0.52, -0.74]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), brass); b.position.set(0.07, y, 0.21); g.add(b); }
  return g;
}

export class StagMarks {
  private readonly group = tag(new THREE.Group(), 'props');
  private of: RoomDef | null = null;
  private worn: THREE.Object3D | null = null;
  constructor(private readonly parent: THREE.Object3D) { this.group.name = 'stag marks'; }
  hide(): void { if (this.of) { this.group.removeFromParent(); this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !m.userData.kits) { m.geometry.dispose(); const mat = m.material as THREE.MeshStandardMaterial; mat.map?.dispose(); mat.dispose(); } }); this.group.clear(); this.of = null; this.worn = null; } }

  sync(w: World, data: KitData, ground: (x: number, y: number) => THREE.Vector3): void {
    if (this.of !== w.def) {
      this.hide(); this.of = w.def;
      this.board(w, data, ground); moodLitAll(this.group);
      const at = this.spot(w, data), slab = at && pieceAlone({ p: SLAB.p, x: at.x, y: at.y, h: 0, rot: 0 } as Inst); // (its own material is the kit's)
      if (slab) this.carve(slab, ground(at.x, at.y));
      this.group.traverse((o) => { o.raycast = () => {}; }); this.parent.add(this.group);
    }
    if (this.worn) this.worn.visible = taleEnded(w);
  }

  private board(w: World, data: KitData, ground: (x: number, y: number) => THREE.Vector3): void {
    const door = markerOf(w.def, 'inn'); if (!door) return;
    const x = door.x + w.dims.w / 2, y = door.y + w.dims.h / 2, inn = data.instances.find((it) => it.p === 'building.village-inn' && Math.hypot(it.x - x, it.y - y) < 12); if (!inn) return;
    // (the marker stands straight out from the inn's front)
    const d = Math.hypot(x - inn.x, y - inn.y), out = { x: (x - inn.x) / d, y: (y - inn.y) / d }, g = new THREE.Group(), iron = new THREE.MeshStandardMaterial({ color: 0x34343c, roughness: 0.5, metalness: 0.4 });
    g.position.copy(ground(inn.x - w.dims.w / 2 + out.x * BOARD.out + out.y * BOARD.right, inn.y - w.dims.h / 2 + out.y * BOARD.out - out.x * BOARD.right)); g.position.y = ground(door.x, door.y).y + BOARD.up; g.rotation.y = Math.atan2(out.x, out.y);
    g.add(new THREE.Mesh(new THREE.BoxGeometry(BOARD.wide, BOARD.high, 0.12), new THREE.MeshStandardMaterial({ map: boardArt(), roughness: 0.95 })));
    for (const s of [-1, 1]) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.4, 0.06), iron), hook = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.1, 0.06], [0, 0.02, 0.28], [0, -0.14, 0.42], [0, -0.05, 0.56], [0, 0.14, 0.56]].map((p) => new THREE.Vector3(...p))), 14, 0.05, 6), iron);
      plate.position.set(s * 0.68, 0, 0.08); hook.position.set(s * 0.68, -0.02, 0.06); g.add(plate, hook);
    }
    this.worn = coat(); this.worn.position.set(0.68, -0.12, 0.6); g.add(this.worn);
    g.traverse((o) => { o.castShadow = o.receiveShadow = true; }); this.group.add(g);
  }

  /** Where the carved stone lies: beside the standing stone that the road comes by, clear of the road and of everything else. */
  private spot(w: World, data: KitData): { x: number; y: number } | null {
    const mid = markerOf(w.def, 'stag'), from = markerOf(w.def, 'before-oldstones'); if (!mid || !from) return null;
    const far = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);
    const near = data.instances.map((it) => ({ p: it.p, x: it.x - w.dims.w / 2, y: it.y - w.dims.h / 2 })).filter((q) => far(q, mid) < 45), road = w.def.markers.filter((m) => /^(road|lane)-\d+-\d+$/.test(m.id) && far(m, mid) < 70);
    const stone = near.filter((q) => q.p === 'dress.standing-stone').sort((a, b) => far(a, from) - far(b, from))[0]; if (!stone) return null;
    // (a road's line from one of its markers to the next)
    const off = (q: { x: number; y: number }): number => road.reduce((d, a) => { const [, r, n] = a.id.split('-'), b = markerOf(w.def, `${a.id.split('-')[0]}-${r}-${+n + 1}`); if (!b) return Math.min(d, far(a, q)); const l = far(a, b) || 1, k = Math.max(0, Math.min(1, ((q.x - a.x) * (b.x - a.x) + (q.y - a.y) * (b.y - a.y)) / (l * l))); return Math.min(d, far({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }, q)); }, 1e3);
    const things = near.filter((q) => !q.p.startsWith('ground.')), all = SLAB.from.flatMap((d) => Array.from({ length: 16 }, (_, n) => ({ x: stone.x + Math.cos((n * Math.PI) / 8) * d, y: stone.y + Math.sin((n * Math.PI) / 8) * d })));
    const good = all.filter((q) => off(q) > SLAB.road && things.every((o) => far(o, q) > SLAB.clear));
    // nearest to the road of those, so that it is passed
    return good.sort((a, b) => off(a) - off(b) || far(a, from) - far(b, from))[0] ?? null;
  }
  /** The stag laid on the slab, each point where a ray from above meets it. */
  private carve(slab: THREE.Object3D, at: THREE.Vector3): void {
    slab.scale.x *= SLAB.wide; slab.scale.z *= SLAB.deep; slab.position.copy(at); slab.position.y -= SLAB.sunk; slab.rotation.y = SLAB.turned; slab.updateMatrixWorld(true);
    const { across: A, along: L } = CUT, geo = new THREE.PlaneGeometry(1, 1, A, L), p = geo.attributes.position, ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), hit: boolean[] = [], c = Math.cos(SLAB.turned), s = Math.sin(SLAB.turned);
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) * CUT.wide, v = -p.getY(i) * CUT.deep;
      ray.set(new THREE.Vector3(at.x + u * c + v * s, at.y + 5, at.z - u * s + v * c), down);
      const h = ray.intersectObject(slab, true)[0]; hit.push(!!h);
      if (h) p.setXYZ(i, h.point.x, h.point.y + CUT.off, h.point.z);
    }
    const idx = geo.index!, keep: number[] = [];
    for (let i = 0; i < idx.count; i += 3) { const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)]; if (t.every((q) => hit[q])) keep.push(...t); }
    geo.setIndex(keep); geo.computeVertexNormals(); geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: stagCut(), roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    const foot = new THREE.Mesh(groundSheet(SLAB.shade), new THREE.MeshStandardMaterial({ map: footShade(), roughness: 1, transparent: true, depthWrite: false }));
    foot.position.copy(at); layOver(foot.geometry, at); foot.renderOrder = 1; foot.receiveShadow = true; this.group.add(foot); moodLitAll(foot);
    m.receiveShadow = true; m.renderOrder = 2; moodLitAll(m); slab.traverse((q) => { q.userData.kits = true; }); this.group.add(slab, m);
  }
}

/**
 * The see-through fade (view3d/fade.ts): a building ghosts only when it stands between the camera and a wizard, never
 * because a fully visible wizard stands beside it; and the knobs from ?fadeKnobs= stay in range.
 */
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { setOpt } from '../src/dev-options';
import { blank, defaultRoof, type Building, type Pt, type Volume } from '../src/world/building/model';
import { newPassage } from '../src/world/building/arcade';
import { M, volumeGroup } from '../src/world/building/mesh';
import { FADE_NEVER, mergeBuilding, rangeLinks, type FadeFloor } from '../src/world/building/place';
import { FADE, FADE_DEFAULTS, Fader, readKnobs } from '../src/view3d/fade';
import { outlinesOf, wallsOf } from '../src/view3d/fade-stub';

/** The game's camera at cam 34: up and toward +z from the wizard, looking at it. */
function camera(): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 500);
  cam.position.set(0, 35, 33);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld(true);
  return cam;
}

/** A one-volume building (a range 6 u tall) whose near face toward the wizard is `gap` u from it, on side `side`. */
function range(side: 'N' | 'E' | 'W' | 'S', gap: number) {
  const [w, d] = side === 'N' || side === 'S' ? [8, 3] : [3, 8];
  const geo = new THREE.BoxGeometry(w, 6, d);
  geo.setAttribute('fadeVol', new THREE.BufferAttribute(new Float32Array(geo.getAttribute('position').count).fill(0), 1));
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial());
  const obj = new THREE.Group().add(mesh);
  const off = gap + (side === 'N' || side === 'S' ? d : w) / 2;
  obj.position.set(side === 'E' ? off : side === 'W' ? -off : 0, 3, side === 'S' ? off : side === 'N' ? -off : 0);
  obj.updateMatrixWorld(true);
  return { obj, box: new THREE.Box3().setFromObject(obj) };
}

/** A block of a building at (x, y, z) (its centre) of size w, h, d, its vertices marked volume `vol`. */
function block(vol: number, [x, y, z]: number[], [w, h, d]: number[]): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  geo.setAttribute('fadeVol', new THREE.BufferAttribute(new Float32Array(geo.getAttribute('position').count).fill(vol), 1));
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial());
}
function building(...meshes: THREE.Mesh[]) {
  const obj = new THREE.Group().add(...meshes);
  obj.updateMatrixWorld(true);
  return { obj, box: new THREE.Box3().setFromObject(obj) };
}

/** A few frames with one wizard standing at the origin: how many pieces are cut, and each volume's fade (0..1). */
function run(o: ReturnType<typeof range>): { n: number; vols: number[] } {
  const fader = new Fader([o]), cam = camera(), size = new THREE.Vector2(1920, 1080);
  for (let f = 0; f < 4; f++) fader.update(cam, [{ x: 0, y: 0, z: 0, h: 2.7 }], 0.1, size);
  const n = fader.count, c = [...(fader as unknown as { cutting: Map<unknown, { lin: number[] }> }).cutting.values()][0];
  const vols = c ? [...c.lin] : [];
  fader.dispose();
  return { n, vols };
}
const cut = (o: ReturnType<typeof range>): number => run(o).n;

describe('building fade', () => {
  it('leaves a building alone when a visible wizard stands beside it', () => {
    const bad: string[] = [];
    for (const side of ['N', 'E', 'W'] as const) for (const gap of [0.5, 1, 1.6]) if (cut(range(side, gap))) bad.push(`${side} ${gap}`);
    expect(bad).toEqual([]);
  });
  it('ghosts a building standing between the camera and the wizard', () => {
    expect(cut(range('S', 0.6))).toBe(1);
    expect(cut(range('S', 2))).toBe(1);
  });
});

describe('building fade, the camera side', () => {
  it('fades a tower standing on the camera side beside the wizards, hiding the ground in front of them', () => {
    // a tower to the south-east, clear of every ray to the wizard's body, over the ground 3 to 5 u in front of it
    const { vols } = run(building(block(0, [5, 3, 6], [3, 6, 3])));
    expect(vols[0]).toBeGreaterThan(0);
  });
  it('leaves a low block standing against a taller one behind it, which it would bare', () => {
    // a low block on the camera side, a taller one right behind it beside the wizard, clear of the rays
    const { vols } = run(building(block(0, [5, 1.5, 6], [3, 3, 3]), block(1, [5, 4, 3], [3, 8, 3])));
    expect(vols[0] ?? 0).toBe(0);
  });
  it('fades a tower there with a turret on its own roof, which goes with it', () => {
    const tower = building(block(0, [5, 3, 6], [3, 6, 3]), block(1, [5, 6.5, 5.4], [1, 3, 1]));
    tower.obj.userData.fadeLinks = [[1], [0]];
    const { vols } = run(tower);
    expect(vols[0]).toBeGreaterThan(0);
    expect(vols[1]).toBeGreaterThan(0);
  });
  it('leaves a porch there standing against the hall it was grown from, though they fade together', () => {
    // (the hall itself hides none of that ground)
    const hall = building(block(0, [5, 1.5, 5], [3, 3, 5]), block(1, [5, 4, 0.9], [3, 8, 3]));
    hall.obj.userData.fadeLinks = [[1], [0]];
    expect(run(hall).vols[0] ?? 0).toBe(0);
  });
  it('leaves a building beside the wizards on the far side alone', () => {
    expect(cut(building(block(0, [5, 3, -4], [3, 6, 3])))).toBe(0);
  });
});

describe('building fade, a gate passage', () => {
  const gate = (): Volume => ({ id: 'g', name: 'gate', poly: [[-2.5, -4], [2.5, -4], [2.5, 4], [-2.5, 4]] as Pt[], base: 0, top: 7, roof: { ...defaultRoof(), kind: 'gable', axis: 'y', pitch: 50 },
    passages: [{ ...newPassage({} as Volume), wall: 0, width: 3, height: 4, orders: 2, ribs: 2, lamps: true }] });
  it('marks the passage\'s tunnel, ribs, lanterns and archivolts apart from its volume (fadeVol -2 - the volume)', () => {
    const v = gate(), d: Building = { ...blank('t'), cell: 1.2, volumes: [v] };
    const m = { wall: new THREE.MeshBasicMaterial(), roof: new THREE.MeshBasicMaterial(), trim: new THREE.MeshBasicMaterial(), frame: new THREE.MeshBasicMaterial(), iron: new THREE.MeshBasicMaterial(), lit: new THREE.MeshBasicMaterial() };
    const vg = volumeGroup(v, d, m), stay = vg.children.filter((c) => c.userData.fadeStay);
    expect(stay.length).toBeGreaterThan(0);
    expect(stay.every((c) => String(c.userData.paint).startsWith('g:'))).toBe(true);
    const g = new THREE.Group(), inner = new THREE.Group();
    inner.add(vg); g.add(inner); mergeBuilding(g);
    const marks = new Set<number>();
    g.traverse((o) => { const fv = (o as THREE.Mesh).geometry?.getAttribute('fadeVol'); if (fv) for (let i = 0; i < fv.count; i++) marks.add(fv.getX(i)); });
    expect([...marks].sort()).toEqual([-2, 0]);
  });
  const gateRun = (o: ReturnType<typeof building>) => {
    const fader = new Fader([o]);
    for (let f = 0; f < 4; f++) fader.update(camera(), [{ x: 0, y: 0, z: 0, h: 2.7 }], 0.1, new THREE.Vector2(1920, 1080));
    const c = [...(fader as unknown as { cutting: Map<unknown, { k: { value: number }; lin: number[]; glin: number[] }> }).cutting.values()][0];
    const r = { vol: c.lin[0], gate: c.glin[0], k: c.k.value };
    fader.dispose();
    return r;
  };
  it('keeps the passage while a wizard stands in it, the circle cut through it', () => {
    // the volume over the wizard, and a rib of its passage just south of it, between it and the camera
    const r = gateRun(building(block(0, [0, 3, 1], [6, 6, 6]), block(-2, [0, 3, 0.5], [4, 0.6, 0.4])));
    expect(r.vol).toBeGreaterThan(0);
    expect(r.gate).toBe(0);
    expect(r.k).toBeGreaterThan(0.5);
  });
  it('fades the passage with its volume when no wizard stands in it', () => {
    const r = gateRun(building(block(0, [0, 3, 6], [6, 6, 2]), block(-2, [0, 3, 5.5], [4, 0.6, 0.4])));
    expect(r.vol).toBeGreaterThan(0);
    expect(r.gate).toBeGreaterThan(0);
  });
  it('says of a point in a passage how far that is faded, and of one elsewhere nothing', () => {
    const fader = new Fader([building(block(0, [0, 3, 6], [6, 6, 2]), block(-2, [0, 3, 5.5], [4, 0.6, 0.4]))]), hangs = new THREE.Vector3(1, 3, 5.5);
    expect(fader.passageGone(hangs)).toBe(0);
    for (let f = 0; f < 4; f++) fader.update(camera(), [{ x: 0, y: 0, z: 0, h: 2.7 }], 0.1, new THREE.Vector2(1920, 1080));
    expect(fader.passageGone(hangs)).toBe(1);
    expect(fader.passageGone(new THREE.Vector3(9, 3, 5.5))).toBe(0);
    fader.dispose();
  });
  it('fades the passage with its volume when the volume only hides the ground in front of the wizards', () => {
    const r = gateRun(building(block(0, [5, 3, 6], [3, 6, 3]), block(-2, [5, 3, 5], [2, 0.6, 0.4])));
    expect(r.vol).toBeGreaterThan(0);
    expect(r.gate).toBeGreaterThan(0);
  });
});

describe('building fade, eaves and ranges', () => {
  it('leaves a range alone when only its eaves reach out over a wizard beside its wall', () => {
    // a wall 3 u thick whose face is 0.5 u east of the wizard, with a roof slab overhanging 1.5 u on the wizard's side
    const tower = building(block(0, [2, 4, 0], [3, 8, 8]), block(0, [1.25, 8.5, 0], [4.5, 1, 8]));
    expect(cut(tower)).toBe(0);
  });
  it('fades a wing of the same height with the range in front of the wizard', () => {
    // range 0 stands south of the wizard (in the way); wing 1 meets it to the east, out of the way
    const o = building(block(0, [0, 3, 3], [6, 6, 2]), block(1, [5, 3, 1], [4, 6, 6]));
    o.obj.userData.fadeLinks = [[1], [0]];
    const { vols } = run(o);
    expect(vols[0]).toBeGreaterThan(0);
    expect(vols[1]).toBeGreaterThan(0);
  });
  it('fades with a volume the lower ones overlapping it, not touching ones or a taller tower', () => {
    // the academy lodge's range and its lower wing; two cloister ranges meeting at a corner; a corner tower over them
    const links = rangeLinks([
      { poly: [[0, 6.5], [11, 6.5], [11, 11], [0, 11]], top: 3.4 },
      { poly: [[3.5, 0], [7.5, 0], [7.5, 6.7], [3.5, 6.7]], top: 3 },
      { poly: [[20, 0], [30, 0], [30, 3.4], [20, 3.4]], top: 2 },
      { poly: [[20, 3.4], [23.4, 3.4], [23.4, 15], [20, 15]], top: 2 },
      { poly: [[20, 0], [24.4, 0], [24.4, 4.4], [20, 4.4]], top: 3.5 },
    ]);
    expect(links).toEqual([[1], [], [], [], [2, 3]]);
  });
  it('fades an upper storey with the one it stands on, and goes by the plans themselves, not their boxes', () => {
    const links = rangeLinks([
      { poly: [[0, 0], [4, 0], [4, 4], [0, 4]], base: 0, top: 3 },
      { poly: [[1, 1], [3, 1], [3, 3], [1, 3]], base: 3, top: 8 },   // a lantern on it
      { poly: [[3, 3], [5, 3], [5, 5], [3, 5]], base: 0, top: 8 },   // a tower at its corner, from the ground
      { poly: [[10, 0], [14, 0], [10, 4]], top: 2 },                 // two triangles whose boxes overlap, not they
      { poly: [[14, 4], [14, 1], [11, 4]], top: 2 },
    ]);
    expect(links).toEqual([[1], [0], [0], [], []]);
  });
  it('fades a turret rising out of a pavilion, and a grown volume with the one it grew from, both ways', () => {
    const links = rangeLinks([
      { id: 'e', poly: [[0, 0], [3, 0], [3, 3], [0, 3]], base: 0, top: 8.6 },          // a pavilion
      { id: 't', poly: [[2, 2], [4, 2], [4, 4], [2, 4]], base: 4.2, top: 11 },          // a turret corbelled out of its corner
      { id: 'm', poly: [[10, 0], [20, 0], [20, 4], [10, 4]], base: 4.4, top: 14 },      // an upper range
      { id: 'x', of: 'm', poly: [[14, 4], [16, 4], [16, 5], [14, 5]], base: 4.4, top: 15 },   // its cross gable, only touching it
    ]);
    expect(links).toEqual([[1], [0], [3], [2]]);
  });
  it('links a merged building\'s volumes (mergeBuilding sets fadeLinks)', () => {
    const v = (id: string, poly: number[][], base: number, top: number): Volume => ({ id, name: id, poly: poly as Pt[], base, top, roof: { ...defaultRoof(), kind: 'flat' } });
    const vols = [v('a', [[0, 0], [5, 0], [5, 3], [0, 3]], 0, 3), v('b', [[1, 1], [4, 1], [4, 2], [1, 2]], 3, 5), v('c', [[8, 0], [10, 0], [10, 3], [8, 3]], 0, 3)];
    const d: Building = { ...blank('t'), cell: 1.2, volumes: vols }, m = { wall: new THREE.MeshBasicMaterial(), roof: new THREE.MeshBasicMaterial(), trim: new THREE.MeshBasicMaterial() };
    const g = new THREE.Group(), inner = new THREE.Group();
    for (const x of vols) inner.add(volumeGroup(x, d, m));
    g.add(inner);
    mergeBuilding(g);
    expect(g.userData.fadeLinks).toEqual([[1], [0], []]);
  });
});

describe('building fade, the short walls it leaves', () => {
  const vol = (id: string, poly: number[][], base: number, top: number, more: Partial<Volume> = {}): Volume => ({ id, name: id, poly: poly as Pt[], base, top, roof: { ...defaultRoof(), kind: 'flat' }, ...more });
  const merged = (vols: Volume[]) => {
    const d: Building = { ...blank('t'), cell: 1, volumes: vols }, m = { wall: new THREE.MeshBasicMaterial(), roof: new THREE.MeshBasicMaterial(), trim: new THREE.MeshBasicMaterial() };
    const g = new THREE.Group(), inner = new THREE.Group();
    for (const x of vols) inner.add(volumeGroup(x, d, m));
    g.add(inner);
    return mergeBuilding(g);
  };
  const vols = (g: THREE.Group) => { const all = new Set<number>(); g.traverse((o) => { const a = (o as THREE.Mesh).geometry?.attributes.fadeVol; if (a) for (let i = 0; i < a.count; i++) all.add(a.getX(i)); }); return all; };
  const floors = (g: THREE.Group) => (g.userData.fadeFloors as FadeFloor[]);
  const box = [[0, 0], [5, 0], [5, 3], [0, 3]];

  it('has them for the volumes standing on the ground, not an upper storey', () => {
    const g = merged([vol('a', box, 0, 3), vol('b', box, 3, 6), vol('c', [[8, 0], [10, 0], [10, 3], [8, 3]], 0, 3)]);
    expect(floors(g).map((f) => f.vol)).toEqual([0, 2]);
  });
  it('stands them at a volume\'s own foot over its footing, whose walls never fade', () => {
    const g = merged([vol('a', box, 0, 3), vol('a~footing', box, -1.5, 0)]);
    expect(vols(g).has(FADE_NEVER)).toBe(true);
    expect(floors(g).map((f) => [f.vol, f.y])).toEqual([[0, 0]]);
  });
  it('leaves a gate\'s way out of them', () => {
    const g = merged([vol('g', [[-2.5, -4], [2.5, -4], [2.5, 4], [-2.5, 4]], 0, 7, { passages: [{ ...newPassage({} as Volume), wall: 0, width: 3, height: 4 }] })]);
    const xs = floors(g)[0].polys.flat().map(([x]) => Math.abs(x));
    expect(floors(g)[0].polys.length).toBe(2);
    expect(Math.min(...xs)).toBeCloseTo(1.5 * M);   // the way's half width
  });
  it('stands them while the building is cut and takes them away after', () => {
    const o = range('S', 0.6), fader = new Fader([o]), cam = camera(), size = new THREE.Vector2(1920, 1080);
    fader.dispose();
    o.obj.userData.fadeFloors = [{ vol: 0, y: 0, polys: [[[-4, -1], [4, -1], [4, 1], [-4, 1]]] }] satisfies FadeFloor[];
    const stub = () => o.obj.getObjectByName('fade-stub');
    expect(stub()).toBeUndefined();
    fader.update(cam, [{ x: 0, y: 0, z: 0, h: 2.7 }], 0.1, size);
    expect(stub()?.visible).toBe(true);
    for (let i = 0; i < 30; i++) fader.update(cam, [{ x: 0, y: 0, z: 40, h: 2.7 }], 0.1, size);
    expect(stub()).toBeUndefined();
    fader.dispose();
  });
  it('runs them round the outline of volumes that meet, with one between only while either stands', () => {
    const sq = (x: number): [number, number][] => [[x, 0], [x + 10, 0], [x + 10, 10], [x, 10]];
    const w = wallsOf(outlinesOf([{ vol: 0, y: 0, polys: [sq(0)] }, { vol: 1, y: 0, polys: [sq(10)] }]));
    expect(w.filter((x) => x.beside < 0).length).toBe(6);   // the four that end at the join run on into the other volume by their thickness
    expect(w.filter((x) => x.beside >= 0).map((x) => [x.vol, x.beside])).toEqual([[0, 1], [1, 0]]);   // drawn only while the other stands
    expect(w.filter((x) => x.beside < 0).reduce((s, x) => s + x.to - x.from, 0)).toBeCloseTo(60 + 4 * 0.8);
    // inward on every side, whichever way round the outline is given
    const r = wallsOf(outlinesOf([{ vol: 0, y: 0, polys: [sq(0).reverse()] }]));
    for (const { a, d, n, from, to } of r) { const u = (from + to) / 2; expect(Math.hypot(a[0] + d[0] * u + n[0] * 5 - 5, a[1] + d[1] * u + n[1] * 5 - 5)).toBeCloseTo(0); }
  });
  it('mitres an outline\'s own corners, inside it whatever their angle', () => {
    const oct = Array.from({ length: 8 }, (_, i): [number, number] => [5 * Math.cos((i * Math.PI) / 4), 5 * Math.sin((i * Math.PI) / 4)]);
    const w = wallsOf(outlinesOf([{ vol: 0, y: 0, polys: [oct] }])), side = 10 * Math.sin(Math.PI / 8);
    expect(w.length).toBe(8);
    for (const x of w) {
      expect([x.from, x.to]).toEqual([0, expect.closeTo(side)]);
      expect(x.from2).toBeCloseTo(0.8 * Math.tan(Math.PI / 8));
      expect(x.to2).toBeCloseTo(side - 0.8 * Math.tan(Math.PI / 8));
    }
  });
  it('makes a narrow pier one solid block', () => {
    const [o] = outlinesOf([{ vol: 0, y: 0, polys: [[[0, 0], [7, 7], [6, 8], [-1, 1]]] }]);
    expect(o.solid).toBe(true);
    expect(wallsOf([o]).map((x) => x.thick)).toEqual([0, 0, 0, 0]);
  });
  it('says how far off the volume beside a wall stands', () => {
    const sq = (x: number): [number, number][] => [[x, 0], [x + 10, 0], [x + 10, 10], [x, 10]];
    const w = wallsOf(outlinesOf([{ vol: 0, y: 0, polys: [sq(0)] }, { vol: 1, y: 0, polys: [sq(10.4)] }, { vol: 2, y: 0, polys: [sq(-12)] }]));
    expect(w.filter((x) => x.beside >= 0).map((x) => [x.vol, x.beside, +x.gap.toFixed(1)])).toEqual([[0, 1, 0.4], [1, 0, 0.4]]);
  });
  it('turns an inward corner without a gap', () => {
    // an L of two volumes: the walls meeting at the inward corner run on by their thickness
    const w = wallsOf(outlinesOf([{ vol: 0, y: 0, polys: [[[0, 0], [20, 0], [20, 5], [0, 5]]] }, { vol: 1, y: 0, polys: [[[0, 5], [5, 5], [5, 20], [0, 20]]] }]));
    const north = w.find((x) => x.vol === 0 && x.n[1] < -0.9 && x.beside < 0)!, east = w.find((x) => x.vol === 1 && x.n[0] < -0.9 && x.beside < 0)!;
    expect(north.to - north.from).toBeCloseTo(15 + 0.8);
    expect(east.to - east.from).toBeCloseTo(15 + 0.8);
  });
});

describe('building fade, what the walls can\'t say', () => {
  const circle = (o: ReturnType<typeof range>) => {
    const fader = new Fader([o]), cam = camera(), size = new THREE.Vector2(1920, 1080);
    for (let f = 0; f < 4; f++) fader.update(cam, [{ x: 0, y: 0, z: 0, h: 2.7 }], 0.1, size);
    const c = [...(fader as unknown as { cutting: Map<unknown, { k: { value: number }; lin: number[] }> }).cutting.values()][0];
    const r = { n: fader.count, k: c?.k.value ?? 0, vol0: c?.lin[0] ?? 0 };
    fader.dispose();
    return r;
  };
  it('fades a short wall under a tall spire (outline levels are shares of the wall height, not the box)', () => {
    // a 5 u wall in front of the wizard with a 12 u spire on it: at box shares the sections cut only the spire
    const b = building(block(0, [0, 2.5, 2], [8, 5, 2]), block(0, [3.5, 6, 3], [1, 12, 1]));
    b.obj.userData.fadeWall = [5];
    expect(run(b).vols[0]).toBeGreaterThan(0);
  });
  it('cuts the circle through a volume past the ones the shader holds', () => {
    const r = circle(building(block(40, [0, 3, 3], [6, 6, 2])));
    expect(r.n).toBe(1);
    expect(r.k).toBeGreaterThan(0.5);
  });
  it('cuts the circle through a volume with no wall to outline (a bare screen)', () => {
    const geo = new THREE.PlaneGeometry(6, 6).translate(0, 3, 3);
    geo.setAttribute('fadeVol', new THREE.BufferAttribute(new Float32Array(geo.getAttribute('position').count).fill(0), 1));
    const r = circle(building(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }))));
    expect(r.n).toBe(1);
    expect(r.k).toBeGreaterThan(0.5);
  });
  it('cuts the circle through a porch roof over a wizard, and leaves the wall behind it whole', () => {
    // a wall whose face is 0.5 u north of the wizard, its roof reaching 2.5 u out over it
    const r = circle(building(block(0, [0, 1.5, -2], [6, 3, 3]), block(0, [0, 3.2, -0.25], [6, 0.4, 5.5])));
    expect(r.n).toBe(1);
    expect(r.k).toBeGreaterThan(0.5);
    expect(r.vol0).toBe(0);
  });
  it('cuts only the circle through a low building (hole), its meshes\' volume marks set aside', () => {
    const o = { ...range('S', 1), hole: true }, mesh = o.obj.children[0] as THREE.Mesh, fader = new Fader([o]);
    mesh.castShadow = true;
    for (let f = 0; f < 4; f++) fader.update(camera(), [{ x: 0, y: 0, z: 0, h: 2.7 }], 0.1, new THREE.Vector2(1920, 1080));
    const c = [...(fader as unknown as { cutting: Map<unknown, { k: { value: number } }> }).cutting.values()][0];
    expect(fader.count).toBe(1);
    expect(c.k.value).toBeGreaterThan(0.5);
    // every uniform the shader declares is given (the renderer reads each one), and its volumes never fade
    const sh = { uniforms: {} as Record<string, unknown>, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <clipping_planes_fragment>' };
    const depth = (mesh.children[0] as THREE.Mesh).material as THREE.Material;   // (what is kept is drawn first, by its depth)
    depth.onBeforeCompile(sh as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
    expect(Object.values(sh.uniforms).every((u) => u != null)).toBe(true);
    expect((sh.uniforms.cutVol as { value: number[] }).value.every((v) => v === 0)).toBe(true);
    expect(mesh.customDepthMaterial).toBeUndefined();
    fader.dispose();
  });
  it('fades a volume the camera stands inside', () => {
    expect(run(building(block(0, [0, 30, 30], [20, 20, 20]))).vols[0]).toBeGreaterThan(0);
  });
  it('casts a faded volume\'s shadow whole until it is half gone, and hands the shadow back', () => {
    const o = range('S', 1), mesh = o.obj.children[0] as THREE.Mesh, fader = new Fader([o]);
    mesh.castShadow = true;
    fader.update(camera(), [{ x: 0, y: 0, z: 0, h: 2.7 }], 0.1, new THREE.Vector2(1920, 1080));
    const d = mesh.customDepthMaterial as THREE.MeshDepthMaterial;
    expect(d).toBeInstanceOf(THREE.MeshDepthMaterial);
    const sh = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <clipping_planes_fragment>' };
    d.onBeforeCompile(sh as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
    expect(sh.fragmentShader).toContain('if (keep < 0.5) discard;');
    expect(sh.fragmentShader).not.toContain('BAYER[q.x');
    fader.dispose();
    expect(mesh.customDepthMaterial).toBeUndefined();
  });
});

describe('fade knobs', () => {
  afterEach(() => { setOpt('fadeKnobs', null, false); readKnobs(); });
  it('reads only its own knobs and clamps them', () => {
    setOpt('fadeKnobs', 'rate=-5, ghost=2,toString=3,constructor=1,in=0,low=0.5', false);
    readKnobs();
    expect(FADE).toEqual({ ...FADE_DEFAULTS, rate: 0.1, ghost: 1, in: 0.01, low: 0.5 });
    expect(Object.keys(FADE).sort()).toEqual(Object.keys(FADE_DEFAULTS).sort());
  });
});

describe('enemies behind things', () => {
  /** A few frames with a wizard far to the side and an enemy at the origin: how many pieces are cut. */
  const behind = (o: ReturnType<typeof range> & { hole?: boolean }): number => {
    const fader = new Fader([o]), cam = camera(), size = new THREE.Vector2(1920, 1080);
    for (let f = 0; f < 4; f++) fader.update(cam, [{ x: 30, y: 0, z: 0, h: 2.7 }], 0.1, size, [{ x: 0, y: 0, z: 0, h: 1.8 }]);
    const n = fader.count;
    fader.dispose();
    return n;
  };
  it('are seen through a tree, and not one standing behind them', () => {
    expect(behind({ ...range('S', 1), hole: true })).toBe(1);
    expect(behind({ ...range('N', 1), hole: true })).toBe(0);
  });
  it('leave a building whole', () => { expect(behind(range('S', 1))).toBe(0); });
});

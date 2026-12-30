/** Trees go down to a stump with somebody behind them (view3d/fade.ts, tree-stump.ts), and come back a moment after. */
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { FADE, Fader, type Shown } from '../src/view3d/fade';
import { cutLevel, sawnFace, trunkAt } from '../src/view3d/tree-stump';

const size = new THREE.Vector2(1920, 1080), wizard: Shown = { x: 0, y: 0, z: 0, h: 2.7 };
function camera(): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 500);
  cam.position.set(0, 35, 33); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true);
  return cam;
}
/** A trunk with a ball of leaves, a caster and the shade under it, `z` u in front of the middle. */
function tree(z = 3, x = 0) {
  const obj = new THREE.Group(), mesh = (g: THREE.BufferGeometry, m: THREE.Material, y: number, data = {}) => { const o = new THREE.Mesh(g, m); o.position.y = y; Object.assign(o.userData, data); obj.add(o); return o; };
  const wood = mesh(new THREE.CylinderGeometry(0.3, 0.3, 4, 12), new THREE.MeshStandardMaterial(), 2);
  const leaves = mesh(new THREE.SphereGeometry(2), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaToCoverage: true }), 5, { foliage: true });
  const lobe = mesh(new THREE.SphereGeometry(1.5), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), 5, { foliageProxy: true });
  const shade = mesh(new THREE.BoxGeometry(3, 0.01, 3), new THREE.MeshBasicMaterial({ transparent: true }), 0.01);
  obj.position.set(x, 0, z); obj.updateMatrixWorld(true);
  return { o: { obj, box: new THREE.Box3().setFromObject(obj), tree: true }, wood, leaves, lobe, shade };
}
let fader: Fader;
const gone = () => [...(fader as unknown as { cutting: Map<unknown, { tree: { lin: number } | null; k: { value: number } }> }).cutting.values()].map((c) => c.tree!.lin);
afterEach(() => fader.dispose());

describe('trees down to the stump', () => {
  it('goes whole for a wizard, an enemy after them and a villager, and leaves its shade and shadow', () => {
    for (const who of ['wizard', 'foe', 'folk']) {
      const t = tree(), was = [t.wood.material, t.leaves.material, t.lobe.material, t.shade.material], cam = camera();
      fader = new Fader([t.o]);
      const step = (dt: number, there = true) => fader.update(cam, there && who === 'wizard' ? [wizard] : [], dt, size, there && who === 'foe' ? [wizard] : [], there && who === 'folk' ? [wizard] : []);
      step(0.1);
      expect(gone()[0], who).toBeCloseTo(0.4);
      expect(t.leaves.visible).toBe(true);
      step(1);
      expect(gone(), who).toEqual([1]);
      expect(t.leaves.visible).toBe(false);
      expect([t.lobe.material, t.shade.material]).toEqual([was[2], was[3]]);
      const top = t.o.obj.getObjectByName('sawn-face') as THREE.Mesh, box = new THREE.Box3().setFromObject(top);
      expect(box.min.y).toBeCloseTo(FADE.stump); expect(box.max.x - box.min.x).toBeCloseTo(0.6, 1);
      // it stays gone a moment, then comes back with all it had
      step(FADE.stay / 2, false);
      expect(gone(), who).toEqual([1]);
      for (let i = 0; i < 20; i++) step(0.1, false);
      expect(fader.count).toBe(0);
      expect([t.wood.material, t.leaves.material, t.lobe.material, t.shade.material]).toEqual(was);
      expect(t.leaves.visible).toBe(true);
      expect(t.o.obj.getObjectByName('sawn-face')).toBeUndefined();
      fader.dispose();
    }
  });

  it('stays whole beside or behind somebody, and a rock in front of a villager does too', () => {
    fader = new Fader([tree(-4).o, tree(3, 8).o]);
    fader.update(camera(), [wizard], 1, size);
    expect(fader.count).toBe(0);
    fader.dispose();
    fader = new Fader([{ ...tree().o, tree: false }]);
    fader.update(camera(), [], 1, size, [], [wizard]);
    expect(fader.count).toBe(0);
  });

  it('stays whole for one behind its foot alone, which opens in the circle', () => {
    const t = tree(1.2); t.wood.geometry = new THREE.CylinderGeometry(0.05, 0.05, 4); t.leaves.position.y = t.lobe.position.y = 20;
    t.o.obj.add(Object.assign(new THREE.Mesh(new THREE.BoxGeometry(6, 0.5, 0.6), new THREE.MeshStandardMaterial()), { name: 'root' }));
    t.o.obj.children.at(-1)!.position.set(0, 0.25, -0.8);
    t.wood.position.x = 3; t.o.obj.updateMatrixWorld(true); t.o.box.setFromObject(t.o.obj);
    fader = new Fader([t.o]);
    for (let i = 0; i < 20; i++) fader.update(camera(), [wizard], 0.1, size);
    const c = [...(fader as unknown as { cutting: Map<unknown, { tree: { lin: number }; k: { value: number } }> }).cutting.values()];
    expect(c.length).toBe(1);
    expect(c[0].tree.lin).toBe(0); expect(c[0].k.value).toBeGreaterThan(0.9);
  });

  it('opens a wide stump in the circle for one close behind it', () => {
    const t = tree(1.4); t.wood.geometry = new THREE.CylinderGeometry(1.2, 1.2, 4, 24);
    fader = new Fader([t.o]);
    for (let i = 0; i < 20; i++) fader.update(camera(), [wizard], 0.1, size);
    const c = [...(fader as unknown as { cutting: Map<unknown, { tree: { lin: number }; k: { value: number } }> }).cutting.values()];
    expect(c[0].tree.lin).toBe(1); expect(c[0].k.value).toBeGreaterThan(0.9);
  });

  it('finds how wide a leaning trunk is where it is cut', () => {
    const t = tree(0); t.o.obj.rotation.z = 0.2; t.o.obj.updateMatrixWorld(true);
    const [at, ...more] = trunkAt(t.o.obj, 1), reach = at.p.map(([x, z]) => Math.hypot(x - at.x, z - at.z));
    expect(more).toEqual([]);
    expect(at.x).toBeCloseTo(-Math.tan(0.2), 1);
    expect(Math.min(...reach)).toBeGreaterThan(0.27); expect(Math.max(...reach)).toBeLessThan(0.32);
    expect(trunkAt(t.o.obj, 20)).toEqual([]);
    // a skin with a gap in it is still one trunk
    const torn = tree(0), whole = trunkAt(torn.o.obj, 0.6)[0].area; torn.wood.geometry = new THREE.CylinderGeometry(0.3, 0.3, 4, 12, 1, true, 0, Math.PI * 1.9);
    expect(trunkAt(torn.o.obj, 0.6).map((l) => l.area / whole > 0.95)).toEqual([true]);
    // two trunks apart: each its own outline, and the sawn face looks up
    const twin = new THREE.Group().add(tree(0, -1).o.obj, tree(0, 1).o.obj), top = sawnFace(twin, cutLevel(twin, 0.6))!, pos = top.geometry.getAttribute('position'), idx = top.geometry.index!;
    expect(trunkAt(twin, 0.6).length).toBe(2);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), down: number[] = [];
    for (let i = 0; i < idx.count; i += 3) {
      a.fromBufferAttribute(pos, idx.getX(i)); b.fromBufferAttribute(pos, idx.getX(i + 1)); c.fromBufferAttribute(pos, idx.getX(i + 2));
      if (b.sub(a).cross(c.sub(a)).y < 0) down.push(i);
    }
    expect(down).toEqual([]);
  });
});

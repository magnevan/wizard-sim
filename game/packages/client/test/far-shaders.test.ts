/** What stands far from the start gets its shaders in play (view3d/far-shaders.ts). */
import { BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Texture, type Material } from 'three';
import { describe, expect, test } from 'vitest';
import { batchKit } from '../src/view3d/kit-batch';
import { FarShaders, NEAR, edgeFrom, type FarHost } from '../src/view3d/far-shaders';

const box = new BoxGeometry(2, 2, 2);
function at(x: number, mat: Material = new MeshStandardMaterial()): Mesh { const m = new Mesh(box, mat); m.position.x = x; m.updateMatrixWorld(true); return m; }
function rig(...meshes: Mesh[]) {
  const world = new Group().add(...meshes), far = new FarShaders(), ready = new Set<unknown>(), made: Mesh[] = [], met: Mesh[] = [];
  const sheet = new Texture(), sent: Texture[] = [];
  const host: FarHost = { busy: false, pictures: () => [sheet], upload: (t) => { sent.push(t); }, compile: (m) => { made.push(m); return [{ isReady: () => ready.has(m.material), program: {}, getUniforms: () => met.push(m) } as never]; } };
  let now = 0;
  return { world, far, ready, made, met, sent, host, frames: (n = 1, ms = 16) => { for (let i = 0; i < n; i++) far.frame(now += ms, host, () => 0); } };
}

describe('far shaders', () => {
  test('only what is far from everybody is left for later, and with nobody there nothing is', () => {
    const near = at(NEAR), far = at(NEAR + 50), friend = at(-400), always = at(900); always.frustumCulled = false;
    const { world, far: f } = rig(near, far, friend, always);
    expect([...f.split(world, [[0, 0], [-400, 0]])]).toEqual([far]);
    expect(f.split(world, []).size).toBe(0);
    expect(f.left).toBe(0);
  });

  test('a crowd of copies is as near as its nearest', () => {
    const many = new InstancedMesh(box, new MeshStandardMaterial(), 2);
    many.setMatrixAt(0, new Matrix4().makeTranslation(500, 0, 0)); many.setMatrixAt(1, new Matrix4().makeTranslation(20, 0, 0));
    expect(edgeFrom(many, 0, 0)).toBeLessThanOrEqual(20);
  });

  test('the nearest go first, four at a time, then the same materials on other shapes; their inputs are asked once none is in hand', () => {
    const shared = new MeshStandardMaterial(), ms = [at(600), at(200, shared), at(300), at(400), at(500), at(210, shared), at(220, shared)];
    (ms[5].geometry = box.clone()).deleteAttribute('uv');
    const { world, far, ready, made, met, sent, frames } = rig(...ms);
    far.split(world, [[0, 0]]); frames(3);
    expect(made).toEqual([ms[1], ms[2], ms[3], ms[4]]);
    ready.add(ms[2].material); frames(3);
    expect(made.slice(4)).toEqual([ms[0]]);
    expect(met).toEqual([]);
    for (const m of ms) ready.add(m.material);
    frames(1);
    expect(made.at(-1)).toBe(ms[5]);
    expect(far.left).toBe(0);
    frames(9);
    expect(sent).toHaveLength(1);   // (the picture they all read)
    expect(met).toHaveLength(6);
    expect(far.working).toBe(false);
  });

  test('they wait while somebody new needs the driver, and one that never says it is ready holds nobody up for good', () => {
    const { world, far, made, host, frames } = rig(at(200), at(300), at(400), at(500), at(600));
    far.split(world, [[0, 0]]); host.busy = true; frames(3);
    expect(made).toEqual([]);
    host.busy = false; frames();
    expect(made).toHaveLength(4);
    frames(2, 40_000);
    expect(made).toHaveLength(5);
  });

  test('a tile of ground cut for the batches is as far as it lies, and is drawn once behind the screen in a plain material', () => {
    const stone = new MeshStandardMaterial(), floor = new Mesh(new PlaneGeometry(10, 10), stone), kit = new Group(); floor.rotation.x = -Math.PI / 2; floor.position.x = 580; floor.userData.floor = { mat: 'stone' };
    kit.add(floor); kit.updateMatrixWorld(true);
    const batch = batchKit(kit); kit.add(batch.group);
    const tile = batch.meshes.find((m) => m.material === stone) as Mesh;
    expect(tile.frustumCulled).toBe(false);
    const { far, made, frames } = rig(at(0));
    expect(far.split(kit, [[0, 0]]).has(tile)).toBe(false);
    expect((tile.material as Material).name).toBe('far');
    frames();
    expect(tile.material).toBe(stone);
    expect(made.map((m) => m.material)).toEqual([stone]);
    far.split(kit, [[570, 0]]);
    expect(tile.material).toBe(stone);
    far.split(kit, [[0, 0]]); far.clear();
    expect(tile.material).toBe(stone);
  });

  test('a stand-in for cut pieces is as far as the nearest of them', () => {
    const w = at(0); w.frustumCulled = false; w.userData.standsFor = [at(400), at(700)];
    expect(Math.round(edgeFrom(w, 0, 0))).toBe(398);
  });
});

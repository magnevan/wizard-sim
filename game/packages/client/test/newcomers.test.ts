/** Who joins the scene in play waits, undrawn and whole, for its shaders (view3d/newcomers.ts). */
import { describe, expect, test } from 'vitest';
import { Group, Mesh, MeshStandardMaterial, Scene, Texture, type Material } from 'three';
import { Newcomers, type Prog } from '../src/view3d/newcomers';

function rig() {
  const scene = new Scene(), world = new Group(), bodies = new Group(), folk = new Group();
  scene.add(world, bodies, folk);
  const ready = new Set<Material>(), made: Mesh[] = [], pictures: Texture[] = [];
  const n = new Newcomers(new Set([bodies, folk]), bodies);
  let now = 0;
  const host = { compile: (m: Mesh): Prog[] => { made.push(m); const worn = m.material as Material; return [{ isReady: () => ready.has(worn) }]; }, upload: (t: Texture) => { pictures.push(t); } };
  const frames = (k = 1) => { for (let i = 0; i < k; i++) n.frame(scene, world, now += 16, host); };
  /** What the frame draws. */
  const drawn = (o: Mesh | Group) => { n.begin(); const v = o.visible; n.end(); return v; };
  return { scene, world, bodies, folk, ready, made, pictures, n, frames, drawn };
}
const mesh = () => new Mesh(undefined, new MeshStandardMaterial());

describe('newcomers', () => {
  test('a new thing is drawn only once all it shows is ready, one program at a time, and out of the haze from the start', () => {
    const { scene, ready, made, frames, drawn } = rig(), drum = new Group(), top = mesh(), arms = mesh();
    drum.add(top, arms); scene.add(drum); frames(3);
    expect(made).toEqual([top]);
    expect((top.material as MeshStandardMaterial).fog).toBe(false);
    expect([drawn(drum), drum.visible]).toEqual([false, true]);
    ready.add(top.material as Material); frames();
    expect(made).toEqual([top, arms]);
    expect(drawn(drum)).toBe(false);
    ready.add(arms.material as Material); frames();
    expect(drawn(drum)).toBe(true);
  });

  test('parts still hidden are made ready after what shows, and hold nobody back', () => {
    const { scene, ready, made, frames, drawn } = rig(), drum = new Group(), sparks = mesh(), top = mesh();
    sparks.visible = false; drum.add(sparks, top); scene.add(drum);
    ready.add(top.material as Material); frames();
    expect(made).toEqual([top, sparks]);
    expect(drawn(drum)).toBe(true);
  });

  test('each of a crowd waits alone, and what was there at the load or wears a ready program does not', () => {
    const { scene, world, folk, ready, n, made, frames, drawn } = rig(), old = mesh(), a = mesh(), b = mesh();
    folk.add(old); n.take(scene, world);
    folk.add(a, b); ready.add(a.material as Material); frames();
    expect(made).toEqual([a, b]);
    expect([old, a, b].map(drawn)).toEqual([true, true, false]);
  });

  test('a body in the fight is kept back under a second, scenery three, whatever the driver says', () => {
    const { scene, bodies, frames, drawn } = rig(), goblin = mesh(), cart = mesh();
    bodies.add(goblin); scene.add(cart); frames(40);
    expect([goblin, cart].map(drawn)).toEqual([false, false]);
    frames(20);
    expect([goblin, cart].map(drawn)).toEqual([true, false]);
    frames(140);
    expect(drawn(cart)).toBe(true);
  });

  test('pictures go over one a frame, each once', () => {
    const { scene, pictures, frames } = rig(), a = mesh(), b = mesh(), t = [new Texture({}), new Texture({})];
    Object.assign(a.material as MeshStandardMaterial, { map: t[0], normalMap: t[1] }); (b.material as MeshStandardMaterial).map = t[0];
    scene.add(a, b); frames();
    expect(pictures).toHaveLength(1);
    frames(5);
    expect(new Set(pictures)).toEqual(new Set(t)); expect(pictures).toHaveLength(2);
  });

  test('the world is left alone, and one taken away before its turn is not compiled', () => {
    const { scene, world, made, frames } = rig(), wall = mesh(), first = mesh(), gone = mesh();
    world.add(wall); scene.add(first, gone); frames();
    scene.remove(gone); frames(200);
    expect(made).toEqual([first]);
    expect((wall.material as MeshStandardMaterial).fog).toBe(true);
  });
});

/** Who joins the scene in play waits, undrawn, for its shaders (view3d/newcomers.ts). */
import { describe, expect, test } from 'vitest';
import { Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PointLight, Scene, Texture, type Material } from 'three';
import { Newcomers, type Prog } from '../src/view3d/newcomers';

function rig(ms = 16) {
  const scene = new Scene(), world = new Group(), bodies = new Group(), folk = new Group();
  scene.add(world, bodies, folk);
  const ready = new Set<Material>(), made: Mesh[] = [], pictures: Texture[] = [];
  const n = new Newcomers(new Set([bodies, folk]), bodies, () => 0);
  let now = 0;
  const host = { compile: (m: Mesh): Prog[] => { made.push(m); const worn = m.material as Material; return [{ isReady: () => ready.has(worn) }]; }, upload: (t: Texture) => { pictures.push(t); } };
  const frames = (k = 1) => { for (let i = 0; i < k; i++) n.frame(scene, world, now += ms, host); };
  /** What the frame draws. */
  const drawn = (o: Mesh) => { n.begin(); const v = o.layers.mask !== 0; n.end(); return v; };
  return { scene, world, bodies, folk, ready, made, pictures, n, frames, drawn };
}
const mesh = () => new Mesh(undefined, new MeshStandardMaterial());

describe('newcomers', () => {
  test('a new person is drawn only once all of them is ready, a few programs at a time, and out of the haze from the start', () => {
    const { folk, ready, made, frames, drawn } = rig(), man = new Group(), parts = [mesh(), mesh(), mesh(), mesh(), mesh()], [body, ...rest] = parts;
    man.add(...parts); folk.add(man); frames(3);
    expect(made).toEqual(parts.slice(0, 3));
    expect((body.material as MeshStandardMaterial).fog).toBe(false);
    ready.add(body.material as Material); frames();
    expect(made).toEqual(parts.slice(0, 4));
    expect(parts.some(drawn)).toBe(false);
    for (const m of rest) ready.add(m.material as Material);
    frames(2);
    expect(parts.every(drawn)).toBe(true);
    expect(body.layers.mask).toBe(1);
  });

  test('what a person or a place gains later waits by itself, and what was drawn stays', () => {
    const { scene, folk, ready, frames, drawn } = rig(), man = new Group(), body = mesh(), arrow = mesh(), place = new Group(), ring = mesh(), cart = mesh();
    man.add(body); folk.add(man); place.add(ring); scene.add(place);
    ready.add(body.material as Material); ready.add(ring.material as Material); frames(3);
    man.add(arrow); place.add(cart); frames(3);
    expect([body, arrow, ring, cart].map(drawn)).toEqual([true, false, true, false]);
  });

  test('a body and a warning on the ground wait behind nobody', () => {
    const { scene, bodies, ready, frames, drawn } = rig(), cart = mesh(), goblin = mesh(), ring = new Mesh(undefined, new MeshBasicMaterial());
    scene.add(cart); frames(3);
    bodies.add(goblin); scene.add(ring); ready.add(goblin.material as Material); ready.add(ring.material); frames();
    expect([cart, goblin, ring].map(drawn)).toEqual([false, true, true]);
  });

  test('parts still hidden are made ready after what shows, and wait only if they are shown before that', () => {
    const { scene, ready, made, frames, drawn } = rig(), drum = new Group(), sparks = mesh(), top = mesh();
    sparks.visible = false; drum.add(sparks, top); scene.add(drum);
    ready.add(top.material as Material); frames();
    expect(made).toEqual([top, sparks]);
    expect(drawn(top)).toBe(true);
    sparks.visible = true; frames();
    expect(drawn(sparks)).toBe(false);
    ready.add(sparks.material as Material); frames();
    expect(drawn(sparks)).toBe(true);
  });

  test('what was there at the load does not wait, nor what wears a ready program', () => {
    const { scene, world, folk, ready, n, made, frames, drawn } = rig(), old = mesh(), a = mesh(), b = mesh();
    folk.add(old); n.take(scene, world);
    folk.add(a, b); ready.add(a.material as Material); frames();
    expect(made).toEqual([a, b]);
    expect([old, a, b].map(drawn)).toEqual([true, true, false]);
  });

  test('a light in a new thing shines while its shapes wait', () => {
    const { scene, frames, drawn } = rig(), cart = new Group(), box = mesh(), light = new PointLight();
    cart.add(box, light); scene.add(cart); frames();
    expect(drawn(box)).toBe(false);
    expect([light.layers.mask, light.visible, cart.visible]).toEqual([1, true, true]);
  });

  test('a body in the fight is kept back a second and a half at most, scenery longer, whatever the driver says', () => {
    const { scene, bodies, frames, drawn } = rig(), goblin = mesh(), cart = mesh();
    bodies.add(goblin); scene.add(cart); frames(80);
    expect([goblin, cart].map(drawn)).toEqual([false, false]);
    frames(20);
    expect([goblin, cart].map(drawn)).toEqual([true, false]);
    frames(600);
    expect(drawn(cart)).toBe(true);
  });

  test('one dressed anew while it waits is drawn once the new look is ready', () => {
    const { scene, ready, frames, drawn } = rig(), cart = mesh(), look = new MeshStandardMaterial();
    scene.add(cart); frames(2);
    cart.material = look; ready.add(look); frames(3);
    expect(drawn(cart)).toBe(true);
  });

  test('programs that never say they are ready give way to the next', () => {
    const { scene, made, frames } = rig(), carts = [mesh(), mesh(), mesh(), mesh()];
    scene.add(...carts); frames(300);
    expect(made).toHaveLength(3);
    frames(100);
    expect(made).toEqual(carts);
  });

  test('says who was drawn before they were ready, but not who was hidden or gone by then', () => {
    const { n, bodies, frames } = rig(200), [goblin, hid, gone] = [mesh(), mesh(), mesh()];
    goblin.name = 'goblin'; bodies.add(goblin, hid, gone); frames();
    expect(n.compiling).toBe(3);
    hid.visible = false; bodies.remove(gone);
    const said: string[] = [];
    for (let i = 0; i < 12; i++) { frames(); said.push(...n.early); }
    expect(said).toEqual([expect.stringMatching(/^goblin after \d+ ms$/)]);
  });

  test('a body waits no longer on a slow machine', () => {
    const { bodies, frames, drawn } = rig(200), goblin = mesh();
    bodies.add(goblin); frames(9);
    expect(drawn(goblin)).toBe(true);
  });

  test('pictures go over one a frame, each once', () => {
    const { scene, ready, pictures, frames } = rig(), a = mesh(), b = mesh(), t = [new Texture({}), new Texture({})];
    Object.assign(a.material as MeshStandardMaterial, { map: t[0], normalMap: t[1] }); (b.material as MeshStandardMaterial).map = t[0];
    ready.add(a.material as Material); ready.add(b.material as Material); scene.add(a, b); frames();
    expect(pictures).toHaveLength(1);
    frames(5);
    expect(new Set(pictures)).toEqual(new Set(t)); expect(pictures).toHaveLength(2);
  });

  test('the world is left alone, and one taken away before its turn is not compiled', () => {
    const { scene, world, made, frames } = rig(), wall = mesh(), first = [mesh(), mesh(), mesh()], gone = mesh();
    world.add(wall); scene.add(...first, gone); frames();
    scene.remove(gone); frames(500);
    expect(made).toEqual(first);
    expect((wall.material as MeshStandardMaterial).fog).toBe(true);
  });
});

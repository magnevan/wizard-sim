import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { censusOf, DrawCount, pieceCategory, tag, tagKit } from '../src/census';
import { batchKit, freeze } from '../src/view3d/kit-batch';

describe('census: categories', () => {
  it('sorts kit pieces by their names', () => {
    const want: [string, string][] = [
      ['setpiece.tree-oak', 'foliage'], ['vine.grow-ivy', 'foliage'], ['setpiece.meadow-grass', 'foliage'], ['setpiece.meadow-ruin', 'props'],
      ['dress.lamp', 'lamps'], ['dress.cap-lantern', 'lamps'], ['vignette.lamp', 'lamps'], ['dress.urn', 'props'],
      ['building.academy-hall', 'buildings'], ['setpiece.bell-tower', 'buildings'], ['setpiece.library', 'buildings'],
      ['edge.wall.straight', 'walls'], ['joint.pier', 'walls'], ['sweep.parapet', 'walls'], ['fence.run', 'walls'],
      ['edge.kerb.straight', 'ground'], ['sweep.kerb', 'ground'], ['cliff.face', 'ground'], ['connector.flight', 'ground'],
      ['fall.curtain', 'water'], ['glyph.run', 'glyphs'], ['setpiece.armillary', 'props'],
    ];
    expect(want.filter(([p, c]) => pieceCategory(p) !== c).map(([p]) => `${p} -> ${pieceCategory(p)}`)).toEqual([]);
  });

  it('tags a kit\'s top-level children by piece, floor and name, keeping a builder\'s own tag', () => {
    const kit = new THREE.Group();
    const piece = new THREE.Group(); piece.userData.inst = 1;
    const water = new THREE.Mesh(); water.userData.floor = { mat: 'water' };
    const lawn = new THREE.Mesh(); lawn.userData.floor = { mat: 'meadow' };
    const grass = new THREE.Mesh(); grass.name = 'margin-grass (12)';
    const own = tag(new THREE.Group(), 'walls'); own.userData.inst = 0;
    const odd = new THREE.Mesh();
    kit.add(piece, water, lawn, grass, own, odd);
    tagKit(kit, [{ p: 'setpiece.tree-oak' }, { p: 'dress.lamp' }]);
    expect([piece, water, lawn, grass, own, odd].map((o) => o.userData.cat)).toEqual(['lamps', 'water', 'ground', 'foliage', 'walls', undefined]);
  });
});

describe('census: counting', () => {
  it('counts walked and updated nodes by inherited category, like frame-cost always has', () => {
    const scene = new THREE.Scene();
    const trees = tag(new THREE.Group(), 'foliage'), hidden = tag(new THREE.Group(), 'props'), parked = tag(new THREE.Group(), 'walls'), loose = new THREE.Group();
    trees.add(new THREE.Mesh(), new THREE.Mesh());
    hidden.visible = false; hidden.add(new THREE.Mesh());
    parked.add(new THREE.Mesh()); freeze(parked);
    loose.add(tag(new THREE.Mesh(), 'water'));
    scene.add(trees, hidden, parked, loose);
    const c = censusOf([scene]);
    // walked: an invisible top-level child isn't walked at all; updated: everything but what is under a frozen node, the scene included
    expect(c.by.foliage).toEqual({ walked: 3, updated: 3 });
    expect(c.by.props).toEqual({ walked: 0, updated: 2 });
    expect(c.by.walls).toEqual({ walked: 2, updated: 1 });
    expect(c.by.water).toEqual({ walked: 1, updated: 1 });
    expect(c.by.other).toEqual({ walked: 1, updated: 2 });
    expect([c.walked, c.updated]).toEqual([7, 9]);
  });

  it('keeps categories apart in the kit batches, and tags each batch with its own', () => {
    const scene = new THREE.Scene(), kit = new THREE.Group();
    scene.matrixAutoUpdate = false; scene.add(kit);
    const mat = new THREE.MeshStandardMaterial(), geo = new THREE.BoxGeometry(1, 1, 1);
    const piece = (cat: 'walls' | 'ground', x: number) => { const g = tag(new THREE.Group(), cat); g.position.x = x; g.add(new THREE.Mesh(geo, mat)); return g; };
    kit.add(piece('walls', 1), piece('ground', 2), piece('walls', 3), piece('ground', 4));
    const b = batchKit(kit);
    expect(b.group.children.map((o) => o.userData.cat).sort()).toEqual(['ground', 'walls']);
  });

  it('counts a frame\'s draws by category: calls and triangles from renderer.info, colour-pass objects once', () => {
    const scene = new THREE.Scene(), trees = tag(new THREE.Group(), 'foliage'), leaf = new THREE.Mesh(), quad = new THREE.Mesh();
    trees.add(leaf); scene.add(trees);
    const info = { render: { calls: 0, triangles: 0 } };
    const fake = { info, renderBufferDirect: () => { info.render.calls++; info.render.triangles += 10; } } as unknown as THREE.WebGLRenderer;
    const d = new DrawCount(fake, [scene]);
    const cam = new THREE.PerspectiveCamera(), draw = (s: THREE.Scene | null, o: THREE.Object3D) => fake.renderBufferDirect(cam, s as THREE.Scene, new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), o, null);
    draw(scene, leaf);   // not counting
    d.start();
    draw(null, leaf); draw(scene, leaf); draw(scene, leaf); draw(scene, quad);
    const r = d.stop();
    expect(r.foliage).toEqual({ calls: 3, tris: 30, inView: 1 });
    expect(r.passes).toEqual({ calls: 1, tris: 10, inView: 1 });
    expect(d.counting).toBe(false);
  });
});

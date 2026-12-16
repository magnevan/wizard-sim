/**
 * The see-through fade (view3d/fade.ts): a building ghosts only when it stands between the camera and a wizard, never
 * because a fully visible wizard stands beside it; and the knobs from ?fadeKnobs= stay in range.
 */
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { setOpt } from '../src/dev-options';
import { rangeLinks } from '../src/lab/building/place';
import { FADE, FADE_DEFAULTS, Fader, readKnobs } from '../src/view3d/fade';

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

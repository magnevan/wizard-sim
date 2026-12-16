import { describe, expect, it } from 'vitest';
import { Mesh, Object3D, PerspectiveCamera, Vector3 } from 'three';
import { DEV_GUARDS, GUARD, createWorld, devGuard } from '@wizard-sim/sim';
import { GuardsFx } from '../src/view3d/fx/guards';
import { sceneX, sceneZ } from '../src/view3d/scene-map';

const cam = new PerspectiveCamera();
cam.position.set(0, 7, 8);
cam.lookAt(0, 0, 0);

function carrier() {
  const node = new Object3D(), axis = new Object3D(), face = new Object3D();
  node.position.set(sceneX(0), 1, sceneZ(0));
  axis.position.y = 1;
  face.position.z = 1;
  node.add(axis, face);
  const c = { node, face, name: 'guard', mid: new Vector3(), axes: [new Vector3(0, .6, 0)], tip: null, held: false, left: true };
  return { c, axis };
}
/** The Spark's bolts (Lightning's BoltBatch): each segment's two ends, for the segments drawn. */
function bolts(fx: GuardsFx): number[] {
  const m = fx.batch.group.getObjectByName('guards.bolts') as Mesh;
  const n = m.geometry.drawRange.count === Infinity ? 0 : m.geometry.drawRange.count / 6;
  const a = m.geometry.attributes.aA.array, b = m.geometry.attributes.aB.array;
  return Array.from({ length: n }, (_, k) => [...a.slice(k * 12, k * 12 + 3), ...b.slice(k * 12, k * 12 + 3)]).flat();
}
/** Drawn on their own glass (guard-glass.ts, not on this bare carrier) and in Lightning's bolts, not in the kit. */
const glassGuards = new Set<number>([GUARD.mirror, GUARD.spark, GUARD.tide, GUARD.prism]);

describe('guard effects', () => {
  it('draws every idle guard and reproduces the same hit geometry after rewind', () => {
    const fx = new GuardsFx(), prop = carrier();
    const w = createWorld(7, 1, { room: 'sanctum', dummies: false });
    const draw = () => {
      fx.draw(w, 1.1, cam, () => prop);
      // the glow, the solid and tinted parts, and the Spark's bolts
      const { glowBuf, solidBuf, tintBuf } = fx.batch;
      return [...[glowBuf, solidBuf, tintBuf].flatMap((buf) => [...buf.pos.slice(0, buf.n * 3)]), ...bolts(fx)];
    };
    for (const [name, id] of DEV_GUARDS) {
      fx.reset();
      devGuard(w, 0, id);
      w.clock[0] = 60;
      w.seats.guardT[0] = 0;
      const idle = draw();
      if (glassGuards.has(id) && id !== GUARD.spark) continue;
      expect(idle.length, name).toBeGreaterThan(0);
      expect(idle.every(Number.isFinite), name).toBe(true);
      w.seats.guardT[0] = 35;
      w.events = [{ tick: 59, kind: 'move', who: 0, x: 0, y: 0, text: id === GUARD.mirror ? 'glance' : 'block' }];
      const before = draw();
      fx.afterStep(w);
      const hit = draw();
      expect(hit.length, name).toBeGreaterThan(before.length);
      fx.rewind(59);
      expect(draw(), name).toEqual(before);
      fx.afterStep(w);
      expect(draw(), name).toEqual(hit);
    }
    fx.dispose();
  });

  it('keeps the Spark bolts in the prongs\' plane when the carrier turns', () => {
    const fx = new GuardsFx(), prop = carrier();
    const w = createWorld(7, 1, { room: 'sanctum', dummies: false });
    devGuard(w, 0, GUARD.spark);
    prop.c.node.rotation.y = Math.PI / 2;
    fx.draw(w, .5, cam, () => prop);
    const xs = bolts(fx).filter((_, k) => k % 3 === 0);
    expect(xs.length).toBeGreaterThan(0);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(.3);
    fx.dispose();
  });
});

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { tag } from '../src/census';
import { CostSwitches, plan, type Pass } from '../src/cost-switches';
import { costOf, CostRun, meanPm, onInRun, RUN_FRAMES, RUNS, SKIP } from '../src/cost-measure';
import type { DrawCount } from '../src/census';
import type { FrameRec } from '../src/profiler';

/** scene > [trees (foliage) > leaf, hall (buildings) > [lamp (lamps), wall], sun (lamps, kept), loose mesh] */
function world() {
  const scene = new THREE.Scene();
  const trees = tag(new THREE.Group(), 'foliage'), leaf = new THREE.Mesh();
  trees.add(leaf);
  const hall = tag(new THREE.Mesh(), 'buildings'), lamp = tag(new THREE.PointLight(), 'lamps'), wall = new THREE.Mesh();
  hall.add(lamp, wall);
  const sun = tag(new THREE.DirectionalLight(), 'lamps'); sun.userData.keep = true;
  const loose = new THREE.Mesh();
  scene.add(trees, hall, sun, loose);
  const fx = tag(new THREE.Scene(), 'effects'), spark = new THREE.Mesh();
  fx.add(spark);
  return { scene, trees, leaf, hall, lamp, wall, sun, loose, fx, spark };
}

const noPasses = () => Object.fromEntries((['shadows', 'effects', 'groundbake', 'msaa', 'scale'] as Pass[]).map((p) => [p, () => {}])) as Record<Pass, (off: boolean) => void>;

describe('cost switches: hiding a category', () => {
  it('cuts whole subtrees of the category and masks a mixed node only', () => {
    const w = world();
    const p = plan([w.scene, w.fx], new Set(['foliage', 'buildings', 'effects']));
    expect([...p.cut.get(w.scene) ?? []]).toEqual([w.trees]);
    expect([...p.cut.get(w.hall) ?? []]).toEqual([w.wall]);   // the wall inherits buildings; the lamp under the hall stays
    expect([...p.cut.get(w.fx) ?? []]).toEqual([w.spark]);    // a scene of the category: its children go
    expect(p.mask).toEqual([w.hall]);
  });

  it('never hides a kept node', () => {
    const w = world();
    const p = plan([w.scene], new Set(['lamps']));
    expect([...p.cut.get(w.hall) ?? []]).toEqual([w.lamp]);
    expect(p.cut.has(w.scene)).toBe(false);
    expect(p.mask).toEqual([]);
  });

  it('takes them out between begin and end only, and puts everything back as it was', () => {
    const w = world();
    const sw = new CostSwitches(() => [w.scene, w.fx], noPasses());
    const kids = w.scene.children, mask = w.hall.layers.mask;
    sw.begin(0);
    expect(w.scene.children).toBe(kids);   // nothing hidden: untouched
    sw.end();
    sw.hide('buildings', true);
    sw.begin(0);
    expect(w.scene.children).toBe(kids);
    expect(w.hall.children).toEqual([w.lamp]);
    expect(w.hall.layers.mask).toBe(0);
    const seen: THREE.Object3D[] = [];
    w.scene.traverseVisible((o) => { if (o.layers.test(new THREE.Layers())) seen.push(o); });
    expect(seen).toEqual([w.scene, w.trees, w.leaf, w.lamp, w.sun, w.loose]);
    sw.end();
    expect(w.hall.children).toEqual([w.lamp, w.wall]);
    expect(w.hall.layers.mask).toBe(mask);
    sw.hide('buildings', false);
    sw.begin(0);
    expect(w.hall.children).toEqual([w.lamp, w.wall]);
    sw.end();
  });

  it('finds things added since, once a second, but not while held', () => {
    const w = world();
    const sw = new CostSwitches(() => [w.scene], noPasses());
    sw.hide('foliage', true);
    sw.begin(0); sw.end();
    const more = tag(new THREE.Group(), 'foliage');
    w.scene.add(more);
    sw.hold = true;
    sw.begin(2000);
    expect(w.scene.children).toContain(more);
    sw.end();
    sw.hold = false;
    sw.begin(2000);
    expect(w.scene.children).not.toContain(more);
    sw.end();
  });

  it('turns a pass off and on once each', () => {
    const calls: string[] = [];
    const passes = noPasses();
    passes.msaa = (off) => calls.push(`msaa ${off}`);
    const sw = new CostSwitches(() => [], passes);
    sw.setOff('msaa', true); sw.setOff('msaa', true); sw.clear(); sw.clear();
    expect(calls).toEqual(['msaa true', 'msaa false']);
  });
});

describe('cost switches: measuring', () => {
  it('alternates on, off, off, on so drift cancels', () => {
    expect(Array.from({ length: 8 }, (_, k) => onInRun(k))).toEqual([true, false, false, true, true, false, false, true]);
  });

  it('sums up the per-pair differences with their spread', () => {
    expect(meanPm([1, 1, 1]).pm).toBe(0);
    const r = costOf([
      { on: true, cpu: [5, 5], gpu: [3, NaN], calls: 120, tris: 9000 }, { on: false, cpu: [2, 2], gpu: [1, 1], calls: 100, tris: 5000 },
      { on: false, cpu: [3, 3], gpu: [NaN], calls: 100, tris: 5000 }, { on: true, cpu: [7, 7], gpu: [NaN], calls: 120, tris: 9000 },
    ]);
    expect(r.cpu.mean).toBe(3.5);
    expect(r.gpu).toEqual({ mean: 2, pm: Infinity });   // only the first pair has GPU timings
    expect([r.calls, r.tris, r.frames]).toEqual([20, 4000, 8]);
  });

  it('steps through its runs, times the frames past the first few, and leaves the switch as it found it', () => {
    const sw = new CostSwitches(() => [], noPasses());
    const frames: FrameRec[] = [];
    let counting = false;
    const draws = {
      get counting() { return counting; },
      start() { counting = true; },
      stop() { counting = false; return { foliage: { calls: sw.isHidden('foliage') ? 10 : 25, tris: 0, inView: 0 } }; },
    } as unknown as DrawCount;
    const run = new CostRun({ cat: 'foliage' }, { switches: sw, draws, lastFrame: () => frames[frames.length - 1] ?? null, frame: (s) => frames.find((f) => f.seq === s) });
    expect(sw.hold).toBe(false);   // the first frames of a run are dropped: the plan may be redone in them
    let seq = 0, guard = 0;
    while (!run.done && guard++ < 1000) {
      // a frame drawn with the switch as it is now: 4 ms with foliage, 1 without; GPU 2 / 1.5
      const on = !sw.isHidden('foliage');
      frames.push({ seq: seq++, cpu: on ? 4 : 1, gpu: new Float32Array([on ? 2 : 1.5, NaN]) } as unknown as FrameRec);
      run.step();
    }
    expect(run.failed).toBe(null);
    expect(run.result!.cpu).toEqual({ mean: 3, pm: 0 });
    expect(run.result!.gpu).toEqual({ mean: 0.5, pm: 0 });
    expect(run.result!.calls).toBe(15);
    expect(run.result!.frames).toBe(RUNS * (RUN_FRAMES - SKIP));
    expect(sw.isHidden('foliage')).toBe(false);
    expect(sw.hold).toBe(false);
  });

  it('puts the switch back when stopped', () => {
    const sw = new CostSwitches(() => [], noPasses());
    sw.hide('walls', true);
    const run = new CostRun({ cat: 'walls' }, { switches: sw, draws: { counting: false } as DrawCount, lastFrame: () => null, frame: () => undefined });
    expect(sw.isHidden('walls')).toBe(false);   // run 0 is "on"
    run.stop('stopped');
    expect(sw.isHidden('walls')).toBe(true);
    expect(run.failed).toBe('stopped');
  });
});

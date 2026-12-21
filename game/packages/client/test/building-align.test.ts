import { describe, expect, it } from 'vitest';
import { alignCamera, facing, poseOf, project, wanted, LONG, type Pair, type Pose } from '../src/world/building/align';
import type { V3 } from '../src/world/building/model';

// corners of a building-sized block, and a few points on its walls
const POINTS: V3[] = [[-10, 0, -6], [10, 0, -6], [10, 0, 6], [-10, 0, 6], [-10, 12, -6], [10, 12, 6], [0, 18, 0], [4, 5, 6]];
const ASPECT = 1.4, VIEW = 1.8;
/** Pairs as a camera in `truth` would see the points. */
function pairsFrom(truth: Pose, pts = POINTS): Pair[] {
  return pts.map((at) => { const a = project(truth, at)!; return { img: [(a[0] / ASPECT + 1) / 2, (1 - a[1]) / 2] as [number, number], at }; });
}

describe('lining a camera up with a picture', () => {
  it('a point straight ahead lands in the middle, one to the right lands right', () => {
    const p = poseOf([0, 5, -40], [0, 5, 0], 30);
    expect(project(p, [0, 5, 0])![0]).toBeCloseTo(0); expect(project(p, [0, 5, 0])![1]).toBeCloseTo(0);
    // looking along +z with y up, the camera's right is -x
    expect(project(p, [-3, 5, 0])![0]).toBeGreaterThan(0);
    expect(project(p, [0, 8, 0])![1]).toBeGreaterThan(0);
    expect(project(p, [0, 5, -60])).toBeNull();
    expect(facing(p)[2]).toBeCloseTo(1);
  });
  it('the picture spot of a view point and back agree', () => {
    const w = wanted([0.5, 0.5], ASPECT, VIEW); expect(w[0]).toBeCloseTo(0); expect(w[1]).toBeCloseTo(0);
    expect(wanted([1, 0], ASPECT, VIEW)).toEqual([ASPECT, 1]);
    // a view narrower than the picture shows it smaller
    expect(wanted([1, 0], 2, 1)[0]).toBeCloseTo(1);
  });
  it('finds the camera a picture was taken from, starting from another view', () => {
    const truth = poseOf([38, 30, 44], [0, 6, 0], 24), start = poseOf([20, 45, 60], [2, 4, -1], 32);
    const got = alignCamera(pairsFrom(truth), start, ASPECT, VIEW)!;
    expect(got.miss).toBeLessThan(1e-4);
    for (let k = 0; k < 3; k++) expect(got.pose.pos[k]).toBeCloseTo(truth.pos[k], 1);
    expect(got.pose.fov).toBeCloseTo(truth.fov, 1);
    expect(got.pose.yaw).toBeCloseTo(truth.yaw, 2); expect(got.pose.pitch).toBeCloseTo(truth.pitch, 2);
  });
  it('gets close from roughly placed points, and reports how far off it is', () => {
    const truth = poseOf([-30, 26, 50], [1, 5, 0], 28), exact = pairsFrom(truth);
    const rough = exact.map((q, i) => ({ ...q, img: [q.img[0] + (i % 2 ? 0.006 : -0.006), q.img[1] + (i % 3 ? 0.005 : -0.005)] as [number, number] }));
    const got = alignCamera(rough, poseOf([-10, 40, 70], [0, 5, 0], 30), ASPECT, VIEW)!;
    expect(got.miss).toBeGreaterThan(0); expect(got.miss).toBeLessThan(0.05);
    expect(Math.hypot(got.pose.pos[0] - truth.pos[0], got.pose.pos[1] - truth.pos[1], got.pose.pos[2] - truth.pos[2])).toBeLessThan(12);
  });
  it('a picture with almost no perspective is lined up with a long lens, not a runaway one', () => {
    // seen from very far with a tiny lens: as good as parallel
    const truth = poseOf([-900, 420, 900], [0, 6, 0], 1.5);
    const got = alignCamera(pairsFrom(truth), poseOf([-30, 40, 60], [0, 5, 0], 28), ASPECT, VIEW)!;
    expect(got.flat).toBe(true); expect(got.pose.fov).toBeCloseTo(LONG);
    expect(got.miss).toBeLessThan(0.03);
    expect(got.pose.pitch).toBeCloseTo(truth.pitch, 1); expect(got.pose.yaw).toBeCloseTo(truth.yaw, 1);
  });
  it('wants four pairs', () => {
    expect(alignCamera(pairsFrom(poseOf([30, 30, 30], [0, 0, 0], 30)).slice(0, 3), poseOf([30, 30, 30], [0, 0, 0], 30), ASPECT, VIEW)).toBeNull();
  });
});

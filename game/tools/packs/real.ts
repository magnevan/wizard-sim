import { ARCH } from '../../packages/sim/src';
import type { Who } from './bench';
const A = ARCH, of = (...q: [number, number][]): Who[] => q.flatMap(([a, n]) => Array<Who>(n).fill(a));
/** The pack, and his seconds, healths lost and runes. */
export const REAL: [string, Who[], number, number, number][] = [
  ['4 archers 2 wheels', of([A.caster, 4], [A.swarmer, 3], [A.wheeler, 2], [A.grabber, 1]), 57, 1.16, 15],
  ['3 grabbers', of([A.swarmer, 2], [A.grabber, 3]), 14, 0, 6],
  ['knight 11 skeletons', of([A.deadKnight, 1], [A.skeleton, 11]), 26, 0.18, 10],
  ['15 skeletons', of([A.skeleton, 15]), 34, 0.39, 12],
  ['3 beekeepers', of([A.beekeeper, 3], [A.swarmer, 3], [A.grabber, 1], [A.caster, 1]), 50, 0.42, 19],
  ['pots grabber shield', of([A.firepot, 2], [A.grabber, 1], [A.shieldbearer, 1]), 38, 0.09, 9],
];

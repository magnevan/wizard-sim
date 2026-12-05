// Small helpers every effect shares, so no effect depends on another's module for them.

/** A stable pseudo-random number in [0, 1) for a seed: the same seed always gives the same value. */
export const hash = (n: number): number => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };

/** A point or direction in the 3D view (x, height, depth). */
export type V3 = [number, number, number];

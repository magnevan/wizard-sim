/**
 * The random numbers glsl.ts NOISE_TEX blends between: a cube of them, SIZE cells a side, each the number NOISE's fxH3
 * gives that cell. The graphics card does the blending.
 */
import * as THREE from 'three';

/** Cells a side: NOISE_TEX divides by it. */
export const SIZE = 64;

function pcg(v: number): number {
  const s = (Math.imul(v, 747796405) + 2891336453) >>> 0, w = Math.imul((s >>> ((s >>> 28) + 4)) ^ s, 277803737) >>> 0;
  return ((w >>> 22) ^ w) >>> 0;
}

/** The cube's bytes, x fastest, then y, then z. */
export function noiseCube(): Uint8Array<ArrayBuffer> {
  const d = new Uint8Array(SIZE ** 3);
  for (let z = 0, i = 0; z < SIZE; z++) {
    const hz = pcg(z + 32768);
    for (let y = 0; y < SIZE; y++) {
      const hy = pcg(((y + 32768) ^ hz) >>> 0);
      for (let x = 0; x < SIZE; x++) d[i++] = pcg(((x + 32768) ^ hy) >>> 0) >>> 24;
    }
  }
  return d;
}

function make(): THREE.Data3DTexture {
  const t = new THREE.Data3DTexture(noiseCube(), SIZE, SIZE, SIZE);
  t.format = THREE.RedFormat;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

/** The uniform NOISE_TEX reads. */
export const NOISE_U = { uNoise3: { value: make() } };

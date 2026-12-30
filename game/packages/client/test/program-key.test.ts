/** A material's program after somebody has wrapped its shader change in another (world/program-key.ts, mood.ts moodLit). */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { moodLit } from '../src/world/mood';

const body = (): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial(); m.onBeforeCompile = (sh) => { sh.fragmentShader += '// a body, tinted when it is hurt'; }; return m; };

describe('a material lit by the mood', () => {
  it('keeps the program of its own shader change, apart from a plain one', () => {
    const [plain, other, a, b] = [new THREE.MeshStandardMaterial(), new THREE.MeshStandardMaterial(), body(), body()]; for (const m of [plain, other, a, b]) moodLit(m);
    expect(a.customProgramCacheKey()).not.toBe(plain.customProgramCacheKey());
    expect(a.customProgramCacheKey()).toBe(b.customProgramCacheKey()); expect(plain.customProgramCacheKey()).toBe(other.customProgramCacheKey());
  });
  it('goes by the key that a material brings along', () => {
    const [a, b] = [body(), body()]; a.customProgramCacheKey = () => 'one'; b.customProgramCacheKey = () => 'two'; moodLit(a); moodLit(b);
    expect(a.customProgramCacheKey()).toMatch(/^one\|/); expect(b.customProgramCacheKey()).toMatch(/^two\|/);
  });
});

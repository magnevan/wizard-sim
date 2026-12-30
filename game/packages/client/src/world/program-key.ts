import * as THREE from 'three';

/**
 * What tells a material's program from others', for a wrapper that puts a shader change of its own over the one `m` has: take it before
 * the change goes on. Three's own answer is the text of `m.onBeforeCompile` whenever it is asked, which by then is the wrapper's text,
 * the same on everything it wraps: then a crystal gets a goblin's shader. why: code/2026-12-30-a-wrapped-material-keeps-its-key
 */
export function programKey(m: THREE.Material): () => string {
  if (m.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey) return m.customProgramCacheKey.bind(m);
  const text = m.onBeforeCompile.toString();
  return () => text;
}

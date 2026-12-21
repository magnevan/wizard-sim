import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';

/**
 * Painted textures, PNG or KTX2. A texture named in content/generated/textures/ktx2.json has a `.ktx2` beside its PNG
 * (scripts/textures-ktx2.mjs); this loads it and hands the GPU the compressed blocks (BC7, BC1/3, ASTC or ETC2, by what
 * the GPU has), else the PNG as before. Rules for a texture that goes this way:
 *  - the shader only samples it: a compressed texture has no picture to draw into a canvas (`.image` is a size only);
 *  - it is already flipped to read like a PNG loaded with flipY (the encoder flips), so UVs don't change.
 * why: code/2026-12-21-ktx2-textures
 */

/** One loaded texture, for the cost report (frame-cost.mjs, `wizardSim.textures()`). */
export interface TexStat {
  name: string;
  /** What the GPU holds: the compressed format's name, or `RGBA8` (a PNG, or no compressed format to transcode to). */
  format: string;
  width: number;
  height: number;
  /** Bytes fetched (a PNG's: from the browser's resource timing, 0 if it has dropped the entry). */
  download: number;
  /** Bytes in video memory, mips included. */
  gpu: number;
}
const stats = new Map<string, TexStat>();
// (a PNG's size comes from resource timing, whose default buffer of 250 entries the kit's models and sounds fill first)
if (typeof performance !== 'undefined') performance.setResourceTimingBufferSize?.(3000);
/** Every texture loaded through here so far. */
export const texStats = (): TexStat[] => [...stats.values()];

const FORMAT_NAMES: Record<number, string> = {
  [THREE.RGBAFormat]: 'RGBA8',
  [THREE.RGBA_BPTC_Format]: 'BC7', [THREE.RGBA_S3TC_DXT5_Format]: 'BC3', [THREE.RGBA_S3TC_DXT1_Format]: 'BC1',
  [THREE.RGBA_ASTC_4x4_Format]: 'ASTC 4x4', [THREE.RGBA_ETC2_EAC_Format]: 'ETC2', [THREE.RGB_ETC2_Format]: 'ETC2 RGB', [THREE.RGB_ETC1_Format]: 'ETC1',
};

let loader: KTX2Loader | null = null;
/** The shared KTX2 loader, told which compressed formats this GPU has by asking a throwaway context. */
function ktx2(): KTX2Loader {
  if (loader) return loader;
  const gl = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('webgl2');
  const has = (n: string) => !!gl?.getExtension(n);
  const probe = { extensions: { has, get: (n: string) => gl?.getExtension(n) ?? null } };
  loader = new KTX2Loader().setTranscoderPath(`${import.meta.env.BASE_URL}basis/`).detectSupport(probe as unknown as THREE.WebGLRenderer);
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return loader;
}

/** A texture's video memory: the compressed mips' blocks, or RGBA8 with a full mip chain. */
function gpuBytes(t: THREE.Texture): number {
  const mips = t.mipmaps as { data?: ArrayBufferView }[] | undefined;
  if (mips?.length && mips[0].data) return mips.reduce((n, m) => n + (m.data?.byteLength ?? 0), 0);
  const { width, height } = t.image as { width: number; height: number };
  return Math.round(width * height * 4 * (t.generateMipmaps ? 4 / 3 : 1));
}

/**
 * Load a painted texture from a `.ktx2` url (transcoded for this GPU) or a PNG url (a TextureLoader), and note its cost
 * under `name`. A `.ktx2` that fails to load throws, so the caller can fall back to the PNG.
 */
export async function loadPainted(name: string, url: string): Promise<THREE.Texture> {
  let t: THREE.Texture, download = 0;
  if (url.endsWith('.ktx2') || url.includes('.ktx2?')) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    const buf = await res.arrayBuffer();
    download = buf.byteLength;
    t = await new Promise<THREE.Texture>((ok, no) => (ktx2() as unknown as { parse: (b: ArrayBuffer, f: (t: THREE.Texture) => void, e: (e: unknown) => void) => void }).parse(buf, ok, no));
  } else {
    // (an <img> load, not fetch, so a PNG still loads from a file:// page; its size, where the browser keeps it, is the transfer)
    t = await new THREE.TextureLoader().loadAsync(url);
    download = (performance.getEntriesByName(new URL(url, location.href).href).pop() as PerformanceResourceTiming | undefined)?.encodedBodySize ?? 0;
  }
  const { width, height } = t.image as { width: number; height: number };
  stats.set(name, { name, format: FORMAT_NAMES[t.format] ?? `format ${t.format}`, width, height, download, gpu: gpuBytes(t) });
  return t;
}

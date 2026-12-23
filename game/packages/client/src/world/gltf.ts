import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const shared = new Map<string, Promise<unknown>>();
/**
 * The pictures a packed model shares with others, in the browser's cache before the model is read, tried twice: three
 * draws a model whose picture didn't come without it, and says nothing.
 */
function sharedPictures(glb: ArrayBuffer, path: string): Promise<unknown> {
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, new DataView(glb).getUint32(12, true)))) as { images?: { uri?: string }[] };
  const get = async (url: string) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); await r.arrayBuffer(); };
  return Promise.all((json.images ?? []).flatMap(({ uri }) => {
    if (!uri) return [];
    const url = path + uri;
    let p = shared.get(url);
    if (!p) { p = get(url).catch(() => get(url)); shared.set(url, p); p.catch(() => shared.delete(url)); }
    return [p];
  }));
}

/** Unzips a model on its way in, if it came gzipped. */
class ModelLoader extends GLTFLoader {
  override parse(data: ArrayBuffer | string, path: string, onLoad: (g: GLTF) => void, onError?: (e: ErrorEvent) => void): void {
    const head = typeof data === 'string' ? null : new Uint8Array(data, 0, Math.min(2, data.byteLength));
    if (head?.[0] !== 0x1f || head[1] !== 0x8b) { super.parse(data, path, onLoad, onError); return; }
    new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      .then(async (b) => { await sharedPictures(b, path); super.parse(b, path, onLoad, onError); }).catch((e) => onError?.(e as ErrorEvent));
  }
}

/** A model loader that reads both the source models (dev) and the packed ones a build ships (pack-art.ts). */
export const modelLoader = (): GLTFLoader => new ModelLoader().setMeshoptDecoder(MeshoptDecoder);

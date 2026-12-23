import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/** Unzips a model on its way in, if it came gzipped. */
class ModelLoader extends GLTFLoader {
  override parse(data: ArrayBuffer | string, path: string, onLoad: (g: GLTF) => void, onError?: (e: ErrorEvent) => void): void {
    const head = typeof data === 'string' ? null : new Uint8Array(data, 0, Math.min(2, data.byteLength));
    if (head?.[0] !== 0x1f || head[1] !== 0x8b) { super.parse(data, path, onLoad, onError); return; }
    new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      .then((b) => super.parse(b, path, onLoad, onError)).catch((e) => onError?.(e as ErrorEvent));
  }
}

/** A model loader that reads both the source models (dev) and the packed ones a build ships (pack-art.ts). */
export const modelLoader = (): GLTFLoader => new ModelLoader().setMeshoptDecoder(MeshoptDecoder);

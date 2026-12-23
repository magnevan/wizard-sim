/**
 * The art as the built game ships it: every picture, model and stone layout the page asks for by URL is packed on its
 * way into dist/ (about a fifth of its size), while the sources in content/ and the dev server stay as they are.
 *
 * - A PNG becomes a WebP: lossless where it has alpha (packed channels, cut-outs) or is tiny, else lossy. A normal map
 *   becomes a 4:4:4 JPEG: WebP halves colour detail, and a normal's directions live in the colour. A JPEG becomes a
 *   lossy WebP.
 * - A GLB keeps its nodes, names, clips and float attributes; its buffers go through meshopt (floats rounded to a
 *   grid of 1/2^bits of their range), its pictures (JPEGs already, colour detail halved) to WebP, and the whole file is
 *   gzipped, which GitHub Pages doesn't do for a .glb. A picture several models carry a copy of (props cut from one
 *   sheet) becomes a file of its own that they name, so it downloads once. world/gltf.ts reads it.
 * - A stone layout goes by columns (world/stones-pack.ts).
 *
 * Results are kept in node_modules/.cache/pack-art, by source and settings. PACK_ART=0 builds with the sources.
 * why: code/2026-12-23-smaller-download
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import type { Plugin } from 'vite';
import { packStones } from './src/world/stones-pack';

const CACHE = join(dirname(fileURLToPath(import.meta.url)), '../../node_modules/.cache/pack-art');

interface Picture { data: Buffer; mime: 'image/webp' | 'image/jpeg' | 'image/png'; ext: string }

/** One picture, smaller. `normal`: a PNG whose channels are directions or slopes. Returned as it was if packing doesn't pay. */
async function packPicture(src: Buffer, normal: boolean): Promise<Picture> {
  const { default: sharp } = await import('sharp');
  const { format, hasAlpha } = await sharp(src).metadata();
  const was: Picture = format === 'png' ? { data: src, mime: 'image/png', ext: '.png' } : { data: src, mime: 'image/jpeg', ext: '.jpg' };
  const alpha = hasAlpha && !(await sharp(src).stats()).isOpaque;
  const lossless = format === 'png' && (alpha || src.length < 40_000);   // (rgb under clear pixels is kept: `exact`)
  const out: Picture = normal && !alpha
    ? { data: await sharp(src).removeAlpha().jpeg({ quality: 90, chromaSubsampling: '4:4:4', mozjpeg: true }).toBuffer(), mime: 'image/jpeg', ext: '.jpg' }
    : { data: await sharp(src).webp(lossless ? { lossless: true, exact: true } : { quality: format === 'png' ? 90 : 83, smartSubsample: true, exact: true }).toBuffer(), mime: 'image/webp', ext: '.webp' };
  return out.data.length < was.data.length * 0.95 ? out : was;
}

const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 } as const;
const BYTES: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const FLOAT = 5126;
/** Bits kept of each float, by what it is; anything not named keeps every bit. */
const BITS: Record<string, number> = { POSITION: 16, NORMAL: 11, TANGENT: 11, TEXCOORD_0: 15, TEXCOORD_1: 15, clip: 16 };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const readGlb = (src: Buffer): { g: any; bin: Buffer } => { const n = src.readUInt32LE(12); return { g: JSON.parse(src.toString('utf8', 20, 20 + n)), bin: src.subarray(28 + n) }; };
/** The pictures inside a GLB, by image. */
function picturesOf({ g, bin }: ReturnType<typeof readGlb>): (Buffer | null)[] {
  return (g.images ?? []).map((im: { bufferView?: number }) => { const v = im.bufferView === undefined ? null : g.bufferViews[im.bufferView]; return v ? bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength) : null; });
}
const sha = (...parts: (string | Uint8Array)[]): string => { const h = createHash('sha1'); for (const p of parts) h.update(p); return h.digest('hex'); };

/** The pictures (by hash) that more than one of a folder's models carries, worth a file of their own. */
const sharedIn = new Map<string, Set<string>>();
function sharedPictures(dir: string): Set<string> {
  let out = sharedIn.get(dir);
  if (!out) {
    const seen = new Map<string, number>();
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.glb')).sort()) for (const h of new Set(picturesOf(readGlb(readFileSync(join(dir, f)))).flatMap((p) => (p && p.length > 20_000 ? [sha(p)] : [])))) seen.set(h, (seen.get(h) ?? 0) + 1);
    sharedIn.set(dir, out = new Set([...seen].filter(([, n]) => n > 1).map(([h]) => h)));
  }
  return out;
}
/** A shared picture's file in dist/assets/, beside the models that name it. */
interface Shared { name: string; data: Buffer }

/** A GLB with its buffers through meshopt and its pictures packed, and the shared pictures it names. */
async function packModel(src: Buffer, shared: Set<string>): Promise<{ data: Buffer; files: Shared[] }> {
  const { MeshoptEncoder } = await import('meshoptimizer');
  await MeshoptEncoder.ready;
  const { g, bin } = readGlb(src), pictures = picturesOf({ g, bin }), files: Shared[] = [];
  if (g.buffers.length !== 1 || g.extensionsRequired?.length) return { data: src, files };

  // what each accessor is for
  const use = new Map<number, string>();
  for (const m of g.meshes ?? []) for (const p of m.primitives) {
    if ((p.mode ?? 4) !== 4) return { data: src, files };
    for (const [k, a] of Object.entries<number>(p.attributes)) use.set(a, k);
    for (const t of p.targets ?? []) for (const [k, a] of Object.entries<number>(t)) use.set(a, k);
    if (p.indices !== undefined) use.set(p.indices, 'indices');
  }
  for (const a of g.animations ?? []) for (const s of a.samplers) use.set(s.output, 'clip');

  const views: object[] = [], chunks: Buffer[] = [];
  let at = 0, unpacked = 0;
  const put = (b: Uint8Array): number => { const o = at, pad = (4 - (b.length % 4)) % 4; chunks.push(Buffer.from(b), Buffer.alloc(pad)); at += b.length + pad; return o; };
  const raw = (b: Uint8Array): number => views.push({ buffer: 0, byteOffset: put(b), byteLength: b.length }) - 1;
  /** Vertex or index data through meshopt, or as it is where that's no smaller. */
  const packed = (b: Uint8Array, count: number, stride: number, mode: 'ATTRIBUTES' | 'TRIANGLES', filter?: 'EXPONENTIAL', target?: number): number => {
    const e = MeshoptEncoder.encodeGltfBuffer(b, count, stride, mode, 0);
    if (!filter && e.length >= b.length) return raw(b);
    unpacked += (4 - (unpacked % 4)) % 4;
    const v = { buffer: 1, byteOffset: unpacked, byteLength: b.length, ...(target ? { target } : {}), extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: put(e), byteLength: e.length, byteStride: stride, count, mode, ...(filter ? { filter } : {}) } } };
    unpacked += b.length;
    return views.push(v) - 1;
  };
  const oldView = (i: number): Buffer => { const v = g.bufferViews[i]; return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); };

  g.accessors.forEach((a: { bufferView?: number; byteOffset?: number; componentType: number; type: keyof typeof COMPONENTS; count: number; sparse?: { indices: { bufferView: number }; values: { bufferView: number } } }, i: number) => {
    if (a.sparse) for (const part of [a.sparse.indices, a.sparse.values]) part.bufferView = raw(oldView(part.bufferView));
    if (a.bufferView === undefined) return;
    const size = BYTES[a.componentType] * COMPONENTS[a.type], from = oldView(a.bufferView), step = g.bufferViews[a.bufferView].byteStride ?? size, what = use.get(i) ?? '';
    const b = new Uint8Array(a.count * size);
    for (let k = 0; k < a.count; k++) b.set(from.subarray((a.byteOffset ?? 0) + k * step, (a.byteOffset ?? 0) + k * step + size), k * size);
    delete a.byteOffset;
    if (what === 'indices') a.bufferView = size > 1 && a.count % 3 === 0 ? packed(b, a.count, size, 'TRIANGLES', undefined, 34963) : raw(b);
    else if (size % 4) a.bufferView = raw(b);   // (meshopt wants whole words)
    else {
      const bits = a.componentType === FLOAT && !a.sparse ? BITS[what] : undefined;
      if (bits) a.bufferView = packed(MeshoptEncoder.encodeFilterExp(new Float32Array(b.buffer), a.count, size, bits, 'SharedComponent'), a.count, size, 'ATTRIBUTES', 'EXPONENTIAL', what === 'clip' ? undefined : 34962);
      else a.bufferView = packed(b, a.count, size, 'ATTRIBUTES');
    }
  });

  // the pictures, and the textures that use them
  let webp = false;
  for (const [i, im] of (g.images ?? []).entries()) {
    const was = pictures[i];
    if (!was) continue;
    const p = await packPicture(was, false);
    im.mimeType = p.mime;
    if (shared.has(sha(was))) { const name = `shared-${sha(p.data).slice(0, 10)}${p.ext}`; files.push({ name, data: p.data }); delete im.bufferView; im.uri = name; }
    else im.bufferView = raw(p.data);
    if (p.mime !== 'image/webp') continue;
    webp = true;
    for (const t of g.textures) if (t.source === i) { t.extensions = { ...t.extensions, EXT_texture_webp: { source: i } }; delete t.source; }
  }
  g.bufferViews = views;
  const need = ['EXT_meshopt_compression', ...(webp ? ['EXT_texture_webp'] : [])];
  g.extensionsRequired = need; g.extensionsUsed = [...(g.extensionsUsed ?? []), ...need];
  g.buffers = [{ byteLength: at }, { byteLength: Math.max(unpacked, 1), extensions: { EXT_meshopt_compression: { fallback: true } } }];

  let json = Buffer.from(JSON.stringify(g)); json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(20), binHead = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + at, 8); head.writeUInt32LE(json.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  binHead.writeUInt32LE(at, 0); binHead.writeUInt32LE(0x004e4942, 4);
  return { data: gzipSync(Buffer.concat([head, json, binHead, ...chunks]), { level: 9 }), files };
}

interface Packed { data: Buffer; ext: string; files: Shared[] }
/** One art file as dist/ gets it: its bytes, its extension and the files it names. */
async function packFile(file: string): Promise<Packed> {
  const src = readFileSync(file), ext = extname(file);
  if (ext === '.glb') return { ext, ...await packModel(src, sharedPictures(dirname(file))) };
  if (ext === '.json') return { data: Buffer.from(JSON.stringify(packStones(JSON.parse(src.toString('utf8'))))), ext, files: [] };
  return { ...await packPicture(src, /-(normal|relief)\.png$/.test(file)), files: [] };
}

/** packFile, through the cache: <key>.json lists what a file became, each part in a file of its own. */
async function cached(file: string): Promise<Packed> {
  const own = [fileURLToPath(import.meta.url), join(dirname(fileURLToPath(import.meta.url)), 'src/world/stones-pack.ts'), join(dirname(fileURLToPath(import.meta.url)), '../../package-lock.json')].map((f) => readFileSync(f));   // (a change to the packing, or to the encoders' versions, leaves no stale result)
  const shared = file.endsWith('.glb') ? [...sharedPictures(dirname(file))].join() : '';
  const key = sha(...own, basename(file), shared, readFileSync(file)), index = join(CACHE, `${key}.json`);
  if (existsSync(index)) {
    const { ext, files } = JSON.parse(readFileSync(index, 'utf8')) as { ext: string; files: string[] };
    return { data: readFileSync(join(CACHE, `${key}.bin`)), ext, files: files.map((name) => ({ name, data: readFileSync(join(CACHE, name)) })) };
  }
  const out = await packFile(file);
  mkdirSync(CACHE, { recursive: true });
  const write = (name: string, data: Buffer | string) => { const f = join(CACHE, name), tmp = `${f}.${process.pid}-${key}`; writeFileSync(tmp, data); renameSync(tmp, f); };   // (whole or not at all: two builds may share the folder)
  for (const f of out.files) write(f.name, f.data);
  write(`${key}.bin`, out.data); write(`${key}.json`, JSON.stringify({ ext: out.ext, files: out.files.map((f) => f.name) }));
  return out;
}

/** What this build made of each art file, by path under content/: the packed file and any shared pictures it names (vite.config.ts gameFiles). */
export const packedFiles = new Map<string, string[]>();

/** The build step: an art file imported by URL is emitted packed. */
export function packArt(): Plugin {
  const emitted = new Set<string>(), refs = new Map<string, { ref: string; files: Shared[] }>();
  return {
    name: 'pack-art', apply: 'build', enforce: 'pre',
    buildStart() { emitted.clear(); refs.clear(); packedFiles.clear(); },
    generateBundle() { for (const [p, { ref, files }] of refs) packedFiles.set(p, [this.getFileName(ref), ...files.map((f) => `assets/${f.name}`)]); },
    async load(id) {
      const m = /^(.*\/content\/.*(?:\.png|\.jpg|\.glb|-stones\.json))\?url$/.exec(id.replace(/\\/g, '/'));
      if (!m || process.env.PACK_ART === '0') return undefined;
      const { data, ext, files } = await cached(m[1]);
      for (const f of files) if (!emitted.has(f.name)) { emitted.add(f.name); this.emitFile({ type: 'asset', fileName: `assets/${f.name}`, source: f.data }); }
      const ref = this.emitFile({ type: 'asset', name: basename(m[1], extname(m[1])) + ext, source: data });
      refs.set(m[1].split('/content/').pop()!, { ref, files });
      return { code: `export default import.meta.ROLLUP_FILE_URL_${ref};`, map: null };
    },
  };
}

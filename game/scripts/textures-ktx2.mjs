// usage: node scripts/textures-ktx2.mjs [name ...] [--check] [--report]
//        (npm run textures:ktx2 -- ...)
// Encodes the painted textures listed in content/generated/textures/ktx2.json to KTX2 (Basis Universal), each beside its
// PNG as <name>.ktx2, for the client's loader (packages/client/src/world/tex-ktx2.ts) to hand the GPU compressed. The PNG
// stays the source of truth (and what the lab pages, the editor and tools read); only a name in ktx2.json is encoded.
//   mode "etc1s"   albedo: small (about 0.4 bit a pixel on disk), the GPU gets BC1/BC3/ETC2/ASTC (4 or 8 bit a pixel)
//   mode "uastc"   normals, heights and anything with data in its alpha (cliff-rock's packed height): near lossless,
//                  zstd packed on disk, the GPU gets BC7/ASTC 4x4 (8 bit a pixel)
//   "normal": true  tunes the encoder for a tangent-space normal map (never perceptual)
// Each entry also records `src` (the PNG's sha1 + the encoder settings), written by this script: --check fails when a
// listed texture has no .ktx2 or its src differs, so an edited PNG can't ship beside a stale .ktx2 (CI runs it in npm run check).
// No names: every listed texture. --report: print what each saves (download bytes; GPU bytes with mips) without encoding.
// The pixels are flipped on the way in (isYFlip) so the .ktx2 reads like a PNG loaded with flipY (a compressed texture
// can't be flipped at upload). why: code/2026-12-21-ktx2-textures
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { encodeToKTX2 } from 'ktx2-encoder';

const here = dirname(fileURLToPath(import.meta.url));
const TEX_DIR = join(here, '../content/generated/textures');
const MANIFEST = join(TEX_DIR, 'ktx2.json');
const ENCODER = JSON.parse(readFileSync(join(here, '../node_modules/ktx2-encoder/package.json'), 'utf8')).version;

/** Encoder settings by mode (part of the src stamp: changing one re-encodes everything of that mode). */
const COMMON = { isKTX2File: true, generateMipmap: true, isYFlip: true };
const SETTINGS = {
  etc1s: { isUASTC: false, qualityLevel: 200, compressionLevel: 2, needSupercompression: false },
  uastc: { isUASTC: true, uastcLDRQualityLevel: 2, enableRDO: false, needSupercompression: true },
};

const sha = (b) => createHash('sha1').update(b).digest('hex');
/** What a texture's .ktx2 is: the PNG's bytes, the .ktx2's own, the mode and the encoder's settings. */
const stamp = (png, e, ktx = Buffer.alloc(0)) => sha(Buffer.concat([png, ktx, Buffer.from(JSON.stringify([e.mode, !!e.normal, SETTINGS[e.mode], COMMON, ENCODER]))]));

/** GPU bytes of w x h with a full mip chain (a third more), at bits a pixel. */
const gpu = (w, h, bits) => Math.round((w * h * bits) / 8 * (4 / 3));
/** What the GPU holds: the PNG as RGBA8 uncompressed; the KTX2 as BC1 (4 bit, opaque ETC1S), else 8 bit (BC3, BC7, ASTC 4x4). */
function gpuBits(mode, hasAlpha) { return mode === 'etc1s' && !hasAlpha ? 4 : 8; }

const main = async () => {
  const args = process.argv.slice(2), check = args.includes('--check'), report = args.includes('--report');
  const names = args.filter((a) => !a.startsWith('--'));
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  let bad = 0, pngTot = 0, ktxTot = 0, gpuBefore = 0, gpuAfter = 0;
  const rows = [];
  for (const [name, e] of Object.entries(manifest)) {
    if (names.length && !names.includes(name)) continue;
    if (!SETTINGS[e.mode]) { console.error(`${name}: unknown mode "${e.mode}" (etc1s | uastc)`); bad++; continue; }
    const pngFile = join(TEX_DIR, `${name}.png`), ktxFile = join(TEX_DIR, `${name}.ktx2`);
    if (!existsSync(pngFile)) { console.error(`${name}: ${name}.png is missing`); bad++; continue; }
    const png = readFileSync(pngFile);
    const decoded = PNG.sync.read(png), { width: w, height: h } = decoded;
    let alpha = false;
    for (let i = 3; i < decoded.data.length; i += 4) if (decoded.data[i] !== 255) { alpha = true; break; }
    if (check) {
      if (!existsSync(ktxFile)) { console.error(`${name}: no ${name}.ktx2 (run npm run textures:ktx2)`); bad++; }
      else if (e.src !== stamp(png, e, readFileSync(ktxFile))) { console.error(`${name}: ${name}.ktx2 is stale against its PNG or settings (run npm run textures:ktx2 ${name})`); bad++; }
      continue;
    }
    let ktx;
    if (report && existsSync(ktxFile)) ktx = readFileSync(ktxFile);
    else if (report) continue;
    else {
      const t0 = Date.now();
      ktx = await encodeToKTX2(new Uint8Array(png), {
        ...SETTINGS[e.mode], ...COMMON, isNormalMap: !!e.normal, isPerceptual: !e.normal,
        isSetKTX2SRGBTransferFunc: !e.normal,
        imageDecoder: async () => ({ width: w, height: h, data: new Uint8Array(decoded.data) }),
      });
      writeFileSync(ktxFile, ktx); e.src = stamp(png, e, Buffer.from(ktx));
      console.log(`${name}: ${e.mode} ${w}x${h}${alpha ? ' alpha' : ''}  ${png.length} -> ${ktx.length} bytes  (${Date.now() - t0} ms)`);
    }
    const before = gpu(w, h, 32), after = gpu(w, h, gpuBits(e.mode, alpha));
    rows.push({ name, mode: e.mode, size: `${w}x${h}`, alpha, png: png.length, ktx: ktx.length, before, after });
    pngTot += png.length; ktxTot += ktx.length; gpuBefore += before; gpuAfter += after;
  }
  if (check) {
    // (the loader takes any .ktx2 it finds beside a PNG, so one no entry names would ship unchecked)
    for (const f of readdirSync(TEX_DIR)) if (f.endsWith('.ktx2') && !manifest[f.slice(0, -5)]) { console.error(`${f}: no entry in ktx2.json (add it, or delete the file)`); bad++; }
    if (bad) process.exit(1); console.log('textures-ktx2: every listed texture has a current .ktx2'); return; }
  if (bad) process.exit(1);
  if (!report) writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  const kb = (n) => `${(n / 1024).toFixed(0)} KB`, mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
  console.log(`\n${'texture'.padEnd(18)}${'mode'.padEnd(7)}${'size'.padEnd(11)}${'PNG'.padStart(9)}${'KTX2'.padStart(9)}${'GPU RGBA8'.padStart(11)}${'GPU packed'.padStart(12)}`);
  for (const r of rows) console.log(`${r.name.padEnd(18)}${r.mode.padEnd(7)}${r.size.padEnd(11)}${kb(r.png).padStart(9)}${kb(r.ktx).padStart(9)}${mb(r.before).padStart(11)}${mb(r.after).padStart(12)}`);
  console.log(`${'total'.padEnd(36)}${mb(pngTot).padStart(9)}${mb(ktxTot).padStart(9)}${mb(gpuBefore).padStart(11)}${mb(gpuAfter).padStart(12)}`);
};
await main();

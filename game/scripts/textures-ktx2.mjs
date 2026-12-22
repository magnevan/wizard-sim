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
/** What the client reads of a picture it can no longer draw (the lawn's mean colour, the paving's joints), written beside the .ktx2s. */
const STATS = join(TEX_DIR, 'ktx2-stats.json');
const ENCODER = JSON.parse(readFileSync(join(here, '../node_modules/ktx2-encoder/package.json'), 'utf8')).version;

/** Encoder settings by mode (part of the src stamp: changing one re-encodes everything of that mode). */
const COMMON = { isKTX2File: true, generateMipmap: true, isYFlip: true };
const SETTINGS = {
  etc1s: { isUASTC: false, qualityLevel: 200, compressionLevel: 2, needSupercompression: false },
  uastc: { isUASTC: true, uastcLDRQualityLevel: 2, enableRDO: false, needSupercompression: true },
};

const STATS_VER = 1;   // bump when greyOut or the sidecar's maths change
const sha = (b) => createHash('sha1').update(b).digest('hex');
/** What a texture's .ktx2 is: the PNG's bytes, the .ktx2's own, the mode and the encoder's settings. */
const stamp = (png, e, ktx = Buffer.alloc(0)) => sha(Buffer.concat([png, ktx, Buffer.from(JSON.stringify([e.mode, !!e.normal, e.grey ?? null, SETTINGS[e.mode], COMMON, ENCODER, STATS_VER]))]));

/** GPU bytes of w x h with a full mip chain (a third more), at bits a pixel. */
const gpu = (w, h, bits) => Math.round((w * h * bits) / 8 * (4 / 3));
/** What the GPU holds: the PNG as RGBA8 uncompressed; the KTX2 as BC1 (4 bit, opaque ETC1S), else 8 bit (BC3, BC7, ASTC 4x4). */
function gpuBits(mode, hasAlpha) { return mode === 'etc1s' && !hasAlpha ? 4 : 8; }

/** Canvas `saturate(s) brightness(b)` on 8-bit sRGB pixels (what kit-render's greyed() drew), in place. */
function greyOut(data, sat, bright) {
  const m = [0.213 + 0.787 * sat, 0.715 - 0.715 * sat, 0.072 - 0.072 * sat, 0.213 - 0.213 * sat, 0.715 + 0.285 * sat, 0.072 - 0.072 * sat, 0.213 - 0.213 * sat, 0.715 - 0.715 * sat, 0.072 + 0.928 * sat];
  const cl = (v) => Math.max(0, Math.min(255, Math.round(v)));
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    data[i] = cl((m[0] * r + m[1] * g + m[2] * b) * bright); data[i + 1] = cl((m[3] * r + m[4] * g + m[5] * b) * bright); data[i + 2] = cl((m[6] * r + m[7] * g + m[8] * b) * bright);
  }
}
const toLin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
/** The picture's mean colour, linear: its 4 x 4 cell means (as meanColour drew it down to 4 x 4 in the client). */
function meanLinear(d) {
  const { width: W, height: H, data } = d, acc = [0, 0, 0];
  for (let cy = 0; cy < 4; cy++) for (let cx = 0; cx < 4; cx++) {
    const s = [0, 0, 0]; let n = 0;
    for (let y = Math.floor(cy * H / 4); y < Math.floor((cy + 1) * H / 4); y++) for (let x = Math.floor(cx * W / 4); x < Math.floor((cx + 1) * W / 4); x++) { const i = (y * W + x) * 4; s[0] += data[i]; s[1] += data[i + 1]; s[2] += data[i + 2]; n++; }
    for (let k = 0; k < 3; k++) acc[k] += toLin(s[k] / n);
  }
  return acc.map((v) => +(v / 16).toFixed(5));
}
/**
 * The flags of a coursed paving picture of 7 courses (the dry basin's tile): for each course, where its upright joints
 * cross it (0 to 1 across the picture), as dips found at both a quarter and three quarters up the course (a crack inside
 * a flag runs aslant, so it never lines up at both). 8 a course, 2 past the last. Was the client's basinJoints.
 */
function basinJoints({ width: W, height: H, data }) {
  const J = new Array(56).fill(2);
  const lum = (y) => { const o = Math.round(y) * W * 4, l = new Float32Array(W); for (let x = 0; x < W; x++) l[x] = 0.3 * data[o + x * 4] + 0.59 * data[o + x * 4 + 1] + 0.11 * data[o + x * 4 + 2]; return l; };
  for (let c = 0; c < 7; c++) {
    const a = lum(H * (1 - (c + 0.25) / 7)), b = lum(H * (1 - (c + 0.75) / 7));
    const dip = (l, x) => l[(x + W) % W] < Math.min(l[(x - 9 + W) % W], l[(x + 9) % W]) - 12;
    const dark = (x) => dip(a, x) && dip(b, x);
    const found = [];
    for (let x = 0; x < W; x++) {
      if (!dark(x) || dark(x - 1)) continue;
      let e = x; while (e - x < W && dark(e + 1)) e++;
      const v = (((x + e) / 2) % W) / W;
      if (!found.some((f) => Math.abs(f - v) < 0.02 || Math.abs(f - v) > 0.98)) found.push(v);
    }
    found.sort((p, q) => p - q).slice(0, 8).forEach((v, i) => { J[c * 8 + i] = +v.toFixed(5); });
  }
  return J;
}

const main = async () => {
  const args = process.argv.slice(2), check = args.includes('--check'), report = args.includes('--report');
  const names = args.filter((a) => !a.startsWith('--'));
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  let bad = 0, pngTot = 0, ktxTot = 0, gpuBefore = 0, gpuAfter = 0;
  const rows = [], stats = {}, onDisk = existsSync(STATS) ? JSON.parse(readFileSync(STATS, 'utf8')) : {};
  for (const [name, e] of Object.entries(manifest)) {
    if (names.length && !names.includes(name)) continue;
    if (!SETTINGS[e.mode]) { console.error(`${name}: unknown mode "${e.mode}" (etc1s | uastc)`); bad++; continue; }
    // (an entry with `from` and `grey: [saturate, brightness]` is that texture redrawn greyed, its own .ktx2 and no PNG)
    const src = e.from ?? name, pngFile = join(TEX_DIR, `${src}.png`), ktxFile = join(TEX_DIR, `${name}.ktx2`);
    if (!existsSync(pngFile)) { console.error(`${name}: ${src}.png is missing`); bad++; continue; }
    const png = readFileSync(pngFile);
    const decoded = PNG.sync.read(png), { width: w, height: h } = decoded;
    if (e.stats === 'mean') stats[name] = { mean: meanLinear(decoded) };
    if (e.stats === 'joints') stats[name] = { joints: basinJoints(decoded) };
    if (e.grey) greyOut(decoded.data, e.grey[0], e.grey[1]);
    let alpha = false;
    for (let i = 3; i < decoded.data.length; i += 4) if (decoded.data[i] !== 255) { alpha = true; break; }
    if (check) {
      if (e.stats && JSON.stringify(stats[name]) !== JSON.stringify(onDisk[name])) { console.error(`${name}: ktx2-stats.json is stale or missing its entry (run npm run textures:ktx2 ${name})`); bad++; }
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
  if (!report) writeFileSync(STATS, `${JSON.stringify(Object.fromEntries(Object.entries({ ...onDisk, ...stats }).filter(([k]) => manifest[k]?.stats)), null, 1)}\n`);
  if (!report) writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  const kb = (n) => `${(n / 1024).toFixed(0)} KB`, mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
  console.log(`\n${'texture'.padEnd(18)}${'mode'.padEnd(7)}${'size'.padEnd(11)}${'PNG'.padStart(9)}${'KTX2'.padStart(9)}${'GPU RGBA8'.padStart(11)}${'GPU packed'.padStart(12)}`);
  for (const r of rows) console.log(`${r.name.padEnd(18)}${r.mode.padEnd(7)}${r.size.padEnd(11)}${kb(r.png).padStart(9)}${kb(r.ktx).padStart(9)}${mb(r.before).padStart(11)}${mb(r.after).padStart(12)}`);
  console.log(`${'total'.padEnd(36)}${mb(pngTot).padStart(9)}${mb(ktxTot).padStart(9)}${mb(gpuBefore).padStart(11)}${mb(gpuAfter).padStart(12)}`);
};
await main();

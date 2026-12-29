// A finished prop's .glb with its pictures as small jpgs and itself as much larger as told (a model in metres is x 1/0.6 in the game's u).
//
// usage: node tools/sprites-3d/shrink-prop.mjs <in.glb> <out.glb> [picture side, px] [times]
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const sharp = createRequire(fileURLToPath(new URL('../../game/package.json', import.meta.url)))('sharp');
const [from, to, side = '512', times = '1'] = process.argv.slice(2);
if (!from || !to) { console.error('usage: node tools/sprites-3d/shrink-prop.mjs <in.glb> <out.glb> [picture side, px] [times]'); process.exit(1); }
const file = readFileSync(from), n = file.readUInt32LE(12), doc = JSON.parse(file.toString('utf8', 20, 20 + n)), bin = file.subarray(28 + n);
const parts = []; let size = 0;
for (const [k, v] of doc.bufferViews.entries()) {
  let bytes = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
  const im = (doc.images ?? []).find((q) => q.bufferView === k);
  if (im) { bytes = await sharp(bytes).resize(+side, +side, { fit: 'inside', withoutEnlargement: true }).removeAlpha().jpeg({ quality: 88, chromaSubsampling: '4:4:4' }).toBuffer(); im.mimeType = 'image/jpeg'; }
  v.byteOffset = size; v.byteLength = bytes.length; const pad = (4 - (bytes.length % 4)) % 4; parts.push(bytes, Buffer.alloc(pad)); size += bytes.length + pad;
}
doc.buffers = [{ byteLength: size }];
if (+times !== 1) { const s = doc.scenes[doc.scene ?? 0]; doc.nodes.push({ name: 'size', children: s.nodes, scale: [+times, +times, +times] }); s.nodes = [doc.nodes.length - 1]; }
let text = Buffer.from(JSON.stringify(doc)); text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 32)]);
const head = Buffer.alloc(20), mid = Buffer.alloc(8);
head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + size, 8); head.writeUInt32LE(text.length, 12); head.write('JSON', 16); mid.writeUInt32LE(size, 0); mid.write('BIN\0', 4);
writeFileSync(to, Buffer.concat([head, text, mid, ...parts]));
console.log(to, `${Math.round((28 + text.length + size) / 1024)} KB`);

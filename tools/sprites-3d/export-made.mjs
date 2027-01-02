// The goblins with jobs as the game's live 3D models, straight from finished .glb files: bodies whose moves were made or
// joined outside Blender, with gear that moves by itself (a drumstick, a crossbow's string), which export.sh's round trip
// through Blender would bake away. Thins the body, shrinks the textures, keeps the moves the game plays under its own names
// and writes game/content/assets/models/<slug>.glb and .json as export_game.py does (then strides.py measures the steps),
// and what they throw or shoot in game/content/assets/goblins/. why: code/2026-12-26-goblins-exported-as-made
//
// usage: node tools/sprites-3d/export-made.mjs <folder of the finished .glb files> [slug ...]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), OUT = join(HERE, '../../game/content/assets/models'), GEAR = join(HERE, '../../game/content/assets/goblins');
const need = createRequire(join(HERE, '../../game/package.json'));
const sharp = need('sharp');
const { MeshoptSimplifier } = await import(need.resolve('meshoptimizer'));
await MeshoptSimplifier.ready;

/** What they let fly, for the game to draw on its way: the file in gear/, and whose hand it leaves (his size is its size). A bolt and an arrow point along +z from their tail. */
const FLY = { 'firepot-pot': ['pot', 'goblin-firepot'], 'cart-bolt': ['bolt', 'goblin-boltcart'], 'rider-arrow': ['arrow', 'goblin-carrier'] };
const TRIS = 7000, COLOUR = 1024, REST = 512;
const FALLS = { death: 'fall', rise: 'rise' };
/** file: the finished model's name. tall: standing height, model units (a goblin 1.98, the wizard in his hat 2.53). moves: the game's name, then the file's. own: his skin is painted as it should be, and he has no fall (FALLS). runs: the move he runs with, where the file has none. tris: what the body may keep, for one who is looked at more. attack: when the wind-up starts, the blow lands and the recovery ends, in seconds. attacks: the same for each of several, by the game's name. tris: what the body may keep, for one who is looked at more. props: what they hold, by name: its bone, and whether it falls from the hand when they do. */
const same = (...moves) => Object.fromEntries(moves.map((m) => [m, m]));
const WHO = {
  'goblin-wheeler': { file: 'wheeler', tall: 1.95, moves: { idle: 'look around', attack0: 'shove with the wheel' }, attack: [0, 0.65, 1.5] },
  'goblin-beekeeper': { file: 'beekeeper', tall: 1.95, moves: { idle: 'look around', stir: 'stir up the bees' } },
  'goblin-piper': { file: 'piper', tall: 2.41, moves: { idle: 'look around', attack0: 'blow the horn' }, attack: [0, 2, 2.6] },
  'goblin-firepot': { file: 'firepot', tall: 1.9, moves: { idle: 'look around', attack0: 'throw a pot' }, attack: [0, 0.7, 1.5] },
  'goblin-drummer': { file: 'drummer', tall: 1.9, moves: { idle: 'look around', drum: 'drum', drummarch: 'drum on the march' } },
  'goblin-boltcart': { file: 'boltcart', tall: 1.9, moves: { idle: 'aim', aim: 'aim', aimleft: 'aim left', aimright: 'aim right', reload: 'reload', reloadleft: 'reload left', reloadright: 'reload right', attack0: 'shoot', shootleft: 'shoot left', shootright: 'shoot right', heaveleft: 'heave left', heaveright: 'heave right' }, attack: [0, 0.1, 0.8] },
  'goblin-shaman': { file: 'shaman', tall: 2.07, moves: { idle: 'look around', attack0: 'cast' }, attack: [0, 1.25, 2.6] },
  // (his own skin and no fall of a goblin's: he is never killed, and lies kicking beside his chair. He sits in tools' armchair.glb, so whatever draws the two makes both as much larger, client view3d/chair.ts)
  'goblin-chief': { file: 'chief', tall: 3.45, own: true, moves: { idle: 'stand', attack0: 'slam', ...Object.fromEntries(['sit', 'sit-throw', 'sit-order', 'tip', 'kick', 'picked-up', 'get-up', 'sulk-down', 'sulk'].map((m) => [m, m])) }, attack: [0, 0.7, 1.5] },
  // (the lake's: client view3d/lord-moves.ts plays him, his heavy trot too)
  landlord: { file: 'landlord-moves', tall: 5.27, own: true, tris: 14000, moves: { walk: 'wade', idle: 'winded', ...same('bell', 'push', 'draw', 'sweep', 'runs', 'beaten', 'winded', 'caught', 'climb', 'drop', 'tears', 'slips', 'sits', 'pounds') }, runs: 'wade' },
  // (the robber of the drowned street, his crossbow in his hands: client view3d/highwayman-moves.ts)
  highwayman: { file: 'highwayman-moves', tall: 2.35, own: true, tris: 9000, moves: { idle: 'stand', ...same('shoot', 'reload', 'shove'), death: 'fall' }, attack: [0, 0.9, 1.3] },
  // (the lake's pike, no biped: client view3d/pike-moves.ts)
  pike: { file: 'pike-moves', tall: 1.2, own: true, tris: 6000, moves: { walk: 'swim', idle: 'swim', swim: 'swim', leap: 'leap', slap: 'slap' }, runs: 'swim' },
  morten: { file: 'morten', tall: 2.4, own: true, moves: { idle: 'stand', ...Object.fromEntries(['welcome', 'talk', 'whisper', 'shrug', 'carry'].map((m) => [m, m])) }, runs: 'walk' },
  'goblin-carrier': { file: 'carrier', tall: 3.23, moves: { idle: 'look around', attack0: 'stone fist', ridershoot: 'rider shoots' }, attack: [0, 0.55, 1.3] },
  // (the war's two, client view3d/war-people.ts: the general in his wagon and the one who reads the letters)
  'war-lord': { file: 'warlord', tall: 4, own: true, tris: 12000, moves: same('idle', 'swing', 'reach', 'daze', 'snatch', 'sits', 'sat', 'pot') },
  'war-reader': { file: 'reader', tall: 1.8, own: true, tris: 9000, moves: same('idle', 'reads', 'stops', 'home', 'clings') },
  // (the wizard of the evening class, client view3d/class-people.ts: his staff and saw go on its bones held and held-top, view3d/class-view.ts)
  vidar: { file: 'vidar-moves', tall: 2.7, own: true, tris: 14000, moves: same('idle', 'saws', 'places', 'throws', 'sprays', 'glows', 'lets-go', 'spent', 'staggers', 'looks', 'shouts', 'breaks', 'kneels') },
  // (the captain of the war's fort, one of the people of a land, client view3d/villagers.ts)
  eskil: { file: 'eskil', tall: 2.6, own: true, tris: 9000, moves: { idle: 'idle' } },
  // (the oath's king and his captain: oath_moves.py makes them, with the blows when the fight has them land, sim oath-sword.ts)
  'oath-king': { file: 'oath-king', tall: 4.9, own: true, tris: 17000, moves: { ...same('idle', 'chop', 'sweep', 'cut', 'back', 'cleave', 'horn', 'horncall', 'stagger', 'leap', 'push', 'hurl', 'tears', 'doorstand', 'doorrush', 'hammer', 'doorswing'), death: 'fall' },
    attacks: { chop: [0, 0.95, 1.55], sweep: [0, 0.85, 1.55], cut: [0, 0.6, 0.85], back: [0, 0.5, 0.8], cleave: [0, 0.85, 1.65], leap: [0, 0.95, 1.5], push: [0, 0.5, 1.1], hurl: [0, 0.9, 1.7], hammer: [0, 0.95, 1.7], doorswing: [0, 0.8, 1.4] }, props: { 'king-sword': ['RightHand', true], horn: ['Hips', false] } },
  'oath-yrsa': { file: 'oath-yrsa', tall: 4.7, own: true, tris: 12000, moves: same('idle', 'brace', 'bracehold', 'shove', 'strike', 'kneeldown', 'kneel', 'kneelup', 'bow', 'dismiss', 'keeps'),
    attacks: { strike: [0, 0.45, 1], shove: [0, 0.45, 1.2] }, props: { 'yrsa-sword': ['RightHand', true], shield: ['LeftHand', true] } },
  // (the sun cult's high priest: sun_moves.py; tall with the wheel's top spike. Nobody kills him, client view3d/sun-people.ts)
  'sun-priest': { file: 'sun-priest', tall: 4.3, own: true, tris: 12000, moves: same('idle', 'lit', 'raise', 'attack0', 'lost', 'gather', 'hold', 'blind', 'kneel', 'sit'), attack: [0, 0.85, 1.6] },
  // (the supper bell's troll and Cook: bell_moves.py. What they hold is in the file all the time, and of no size in a move without it: the game puts whatever may fall, or hangs elsewhere than in a hand, back to its size before each pose)
  'bell-troll': { file: 'troll', tall: 7, own: true, tris: 16000, moves: same('idle', 'hurry', 'sniff', 'batter', 'swat', 'eat', 'lick', 'sit', 'situp', 'sitswat', 'sulk', 'stagger', 'sleep', 'take'), runs: 'hurry',
    attacks: { batter: [0, 1.42, 2.4], swat: [0, 0.68, 1.4], sitswat: [0, 0.57, 1.2] }, props: { ladle: ['RightHand', false] } },
  'bell-cook': { file: 'cook', tall: 3, own: true, tris: 12000, moves: { ...same('idle', 'hammer', 'splash', 'swing', 'rush', 'bare', 'plead', 'drop', 'dazed', 'getup'), death: 'fall' },
    attacks: { splash: [0, 0.7, 1.4], swing: [0, 0.55, 1.1] }, props: { ladle: ['RightHand', false], lid: ['LeftHand', false] } },
  // (the coachmen on the roads, sim gang.ts, client view3d/gang.ts: gang_moves.py, then gang_paint.py, and the crossbowman with the lake robber's own moves. Her door is the game's to draw)
  'gang-crossbow': { file: 'gang-crossbow', lift: 1.35, tall: 2.45, own: true, tris: 9000, moves: { idle: 'stand', ...same('shoot', 'reload', 'shove', 'call'), death: 'fall', rise: 'rise' }, attack: [0, 0.9, 1.3] },
  'gang-roper': { file: 'gang-roper', lift: 1.35, tall: 2.3, own: true, tris: 9000, moves: { ...same('idle', 'pull', 'hold', 'attack0', 'call'), death: 'fall', rise: 'rise' }, attack: [0, 0.55, 1.05] },
  'gang-doorwoman': { file: 'gang-doorwoman', lift: 1.35, tall: 2.65, own: true, tris: 9000, moves: { idle: 'bare', walk: 'barewalk', ...same('set', 'lift', 'attack0', 'call'), death: 'fall', rise: 'rise' }, runs: 'barerun', attack: [0, 0.75, 1.4] },
  'gang-fencer': { file: 'gang-fencer', lift: 1.35, tall: 2.65, own: true, tris: 9000, moves: { ...same('idle', 'attack0', 'lunge', 'step', 'call'), death: 'fall', rise: 'rise' }, attack: [0, 0.4, 0.95], props: { sword: ['RightHand', true] } },
  'gang-captain': { file: 'gang-captain', lift: 1.35, tall: 3.4, own: true, tris: 10000, moves: { ...same('idle', 'attack0', 'whistle', 'call'), death: 'fall', rise: 'rise' }, attack: [0, 0.8, 1.5] },
};

const KIND = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5122: Int16Array, 5121: Uint8Array };
const WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function open(path) {
  const file = readFileSync(path), n = file.readUInt32LE(12);
  const doc = JSON.parse(file.toString('utf8', 20, 20 + n)), bin = file.subarray(28 + n);
  const read = (i) => {
    const a = doc.accessors[i], v = doc.bufferViews[a.bufferView], T = KIND[a.componentType], w = WIDE[a.type], one = w * T.BYTES_PER_ELEMENT;
    const at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), step = v.byteStride ?? one, bytes = new Uint8Array(a.count * one);
    for (let k = 0; k < a.count; k++) bytes.set(bin.subarray(at + k * step, at + k * step + one), k * one);
    return new T(bytes.buffer);
  };
  const image = (i) => { const v = doc.bufferViews[doc.images[i].bufferView]; return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); };
  return { doc, read, image };
}

/** The new file's binary part and the tables that point into it. */
class Pack {
  parts = []; size = 0; bufferViews = []; accessors = [];
  view(bytes, target) {
    const pad = (4 - (bytes.length % 4)) % 4;
    this.bufferViews.push({ buffer: 0, byteOffset: this.size, byteLength: bytes.length, ...(target && { target }) });
    this.parts.push(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length), Buffer.alloc(pad)); this.size += bytes.length + pad;
    return this.bufferViews.length - 1;
  }
  add(data, type, { target, bounds, normalized } = {}) {
    const w = WIDE[type], a = { bufferView: this.view(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), target), type, count: data.length / w,
      componentType: +Object.keys(KIND).find((k) => data instanceof KIND[k]), ...(normalized && { normalized }) };
    if (bounds) for (const [key, pick] of [['min', Math.min], ['max', Math.max]]) a[key] = Array.from({ length: w }, (_, c) => { let m = data[c]; for (let k = c; k < data.length; k += w) m = pick(m, data[k]); return m; });
    this.accessors.push(a); return this.accessors.length - 1;
  }
}

/** Fewer triangles over the same corners, then only the corners still used. */
function thin(prim, read, goal) {
  const at = Object.fromEntries(Object.entries(prim.attributes).map(([k, i]) => [k, read(i)]));
  const count = at.POSITION.length / 3;
  let index = Uint32Array.from(read(prim.indices));
  if (index.length / 3 > goal) {
    // what must not be merged: corners that face or are painted differently, or that hang on other bones (each bone has a
    // spot of its own to be blended between; without it a hand and the skirt beside it share a triangle that stretches)
    const N = 8, extra = new Float32Array(count * N), spot = (b, c) => { const x = Math.sin(b * 12.9898 + c * 78.233) * 43758.5453; return x - Math.floor(x); };
    for (let k = 0; k < count; k++) {
      extra.set(at.NORMAL.subarray(k * 3, k * 3 + 3), k * N); extra.set(at.TEXCOORD_0.subarray(k * 2, k * 2 + 2), k * N + 3);
      if (at.JOINTS_0) for (let c = 0; c < 3; c++) for (let j = 0; j < 4; j++) extra[k * N + 5 + c] += at.WEIGHTS_0[k * 4 + j] * spot(at.JOINTS_0[k * 4 + j], c);
    }
    [index] = MeshoptSimplifier.simplifyWithAttributes(index, at.POSITION, 3, extra, N, [0.4, 0.4, 0.4, 0.6, 0.6, 2, 2, 2], null, goal * 3, 0.05);
  }
  const place = new Map();   // each corner still used, to its place in the new file
  index = index.map((v) => { if (!place.has(v)) place.set(v, place.size); return place.get(v); });
  const used = place.size;
  const kept = Object.fromEntries(Object.entries(at).map(([k, data]) => {
    const w = data.length / count, out = new data.constructor(used * w);
    for (const [v, to] of place) out.set(data.subarray(v * w, v * w + w), to * w);
    return [k, out];
  }));
  return { index: used < 65536 ? Uint16Array.from(index) : index, kept, tris: index.length / 3 };
}

/** Goblin skin brought to the warband's: its yellow-green turned a little greener, stronger and lighter (export_game.py tint_skin's idea, over the hues these eight are painted in). */
const SKIN = { turn: 5, sat: 1.3, val: 1.04 };
function tintSkin(px) {
  const ease = (x) => Math.max(0, Math.min(1, x));
  for (let i = 0; i < px.length; i += 3) {
    const [r, g, b] = [px[i] / 255, px[i + 1] / 255, px[i + 2] / 255], hi = Math.max(r, g, b), d = Math.max(hi - Math.min(r, g, b), 1e-6), s = d / Math.max(hi, 1e-6);
    const hue = (hi === r ? (((g - b) / d) % 6 + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
    const k = ease((hue - 52) / 10) * ease((100 - hue) / 10) * ease((s - 0.2) / 0.15);   // his skin: not the wood, the brass or the straw
    if (!k) continue;
    const s2 = ease(s * (1 + (SKIN.sat - 1) * k)), v2 = ease(hi * (1 + (SKIN.val - 1) * k)), h2 = (hue + SKIN.turn * k) / 60;
    [5, 3, 1].forEach((n, c) => { const f = (n + h2) % 6; px[i + c] = Math.round(255 * v2 * (1 - s2 * ease(Math.min(f, 4 - f)))); });
  }
}

/** The bytes of a .glb: its text, and its pack behind it. */
function glb(out, pack) {
  let text = Buffer.from(JSON.stringify(out)); text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 32)]);
  const head = Buffer.alloc(20), mid = Buffer.alloc(8);
  head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + pack.size, 8); head.writeUInt32LE(text.length, 12); head.write('JSON', 16);
  mid.writeUInt32LE(pack.size, 0); mid.write('BIN\0', 4);
  return Buffer.concat([head, text, mid, ...pack.parts]);
}

async function make(folder, slug) {
  const who = WHO[slug], { doc, read, image } = open(join(folder, `${who.file}.glb`)), pack = new Pack();
  let tris = 0;
  const meshes = doc.meshes.map((m, k) => ({ ...m, primitives: m.primitives.map((p) => {
    const t = thin(p, read, k ? (who.tris ? 2000 : 1400) : who.tris ?? TRIS); tris += t.tris;
    const attributes = Object.fromEntries(Object.entries(t.kept).map(([name, d]) => [name, pack.add(d, doc.accessors[p.attributes[name]].type, { target: 34962, bounds: name === 'POSITION', normalized: doc.accessors[p.attributes[name]].normalized })]));
    return { attributes, indices: pack.add(t.index, 'SCALAR', { target: 34963 }), material: p.material };
  }) }));
  const skins = doc.skins.map((s) => ({ ...s, inverseBindMatrices: pack.add(read(s.inverseBindMatrices), 'MAT4') }));

  const colour = new Set(doc.materials.map((m) => doc.textures[m.pbrMetallicRoughness.baseColorTexture?.index]?.source));
  const skin = doc.textures[doc.materials[0].pbrMetallicRoughness.baseColorTexture.index].source;   // the body's own picture, not the gear's
  const images = [];
  for (let i = 0; i < doc.images.length; i++) {
    const side = colour.has(i) ? COLOUR : REST;
    const { data, info } = await sharp(image(i)).resize(side, side, { fit: 'inside', withoutEnlargement: true }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    if (i === skin && !who.own) tintSkin(data);
    if (who.lift && colour.has(i)) for (let k = 0; k < data.length; k++) data[k] = Math.round(255 * (1 - (1 - data[k] / 255) ** who.lift)); // (the darks only: dark cloth, seen small on grass)
    const jpg = await sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } }).jpeg({ quality: 88, chromaSubsampling: '4:4:4' }).toBuffer();
    images.push({ bufferView: pack.view(jpg), mimeType: 'image/jpeg' });
  }

  const clips = {}, times = new Map(), rest = doc.animations.find((x) => x.name === who.moves.idle);
  const names = { walk: 'walk', run: who.runs ?? 'run', ...who.moves, ...(who.own ? {} : FALLS) };
  const animations = Object.entries(names).map(([name, from]) => {
    const a = doc.animations.find((x) => x.name === from);
    if (!a) throw new Error(`${slug}: no move called "${from}" in ${doc.animations.map((x) => x.name)}`);
    const samplers = [], channels = [];
    let length = 0;
    // gear the move says nothing about (a fall's crossbow) stands as it does at rest
    const said = new Set(a.channels.map((c) => c.target.node + c.target.path));
    for (const c of rest.channels) if (!said.has(c.target.node + c.target.path)) {
      const s = rest.samplers[c.sampler], v = read(s.output), w = v.length / read(s.input).length;
      doc.nodes[c.target.node][c.target.path] = Array.from(v.slice(0, w));
    }
    for (const c of a.channels) {
      const s = a.samplers[c.sampler], t = read(s.input), v = read(s.output), w = v.length / t.length;
      length = Math.max(length, t[t.length - 1]);
      let still = true;
      for (let k = w; k < v.length && still; k++) still = Math.abs(v[k] - v[k % w]) < 1e-4;
      const at = still ? t.slice(0, 1) : t, key = at.join();
      if (!times.has(key)) times.set(key, pack.add(at, 'SCALAR', { bounds: true }));
      const turn = c.target.path === 'rotation', data = still ? v.slice(0, w) : v;
      const output = pack.add(turn ? Int16Array.from(data, (x) => Math.round(Math.max(-1, Math.min(1, x)) * 32767)) : data, turn ? 'VEC4' : c.target.path === 'weights' ? 'SCALAR' : 'VEC3', { normalized: turn });
      channels.push({ sampler: samplers.length, target: c.target });
      samplers.push({ input: times.get(key), output, interpolation: s.interpolation ?? 'LINEAR' });
    }
    // a still channel holds one key, so one of them says how long the move is
    if (length > 0 && samplers.every((s) => pack.accessors[s.input].max[0] < length)) throw new Error(`${slug}: ${name} has no moving part to its end`);
    clips[name] = { source: from, duration: +length.toFixed(4) };
    return { name, samplers, channels };
  });

  const body = doc.accessors[doc.meshes[0].primitives[0].attributes.POSITION], high = body.max[1] - body.min[1], scale = who.tall / high;
  const nodes = [...doc.nodes, { name: 'turn', children: doc.scenes[doc.scene ?? 0].nodes, scale: [scale, scale, scale] }];
  const out = { asset: { version: '2.0', generator: 'wizard-sim export-made.mjs' }, scene: 0, scenes: [{ name: 'Scene', nodes: [nodes.length - 1] }], nodes, meshes, skins,
    materials: doc.materials, textures: doc.textures, samplers: doc.samplers, images, animations, accessors: pack.accessors, bufferViews: pack.bufferViews, buffers: [{ byteLength: pack.size }] };
  const file = glb(out, pack);
  writeFileSync(join(OUT, `${slug}.glb`), file);
  const meta = { slug, fps: 24, clips, attacks: Object.entries(who.attacks ?? (who.attack ? { attack0: who.attack } : {})).map(([clip, [first, hit, last]]) => ({ clip, first, hit, last, cut: null })),
    casts: {}, yaw: {}, release: {}, soft: [], height: who.tall, props: Object.entries(who.props ?? {}).map(([name, [bone, drop]]) => ({ node: `${name} carrier`, name, bone, drop })), tris, bones: skins[0].joints.map((j) => nodes[j].name) };
  writeFileSync(join(OUT, `${slug}.json`), JSON.stringify(meta, null, 1));
  console.log(slug, `${tris} triangles`, `${Math.round(file.length / 1024)} KB`, Object.entries(clips).map(([k, c]) => `${k} ${c.duration}`).join(', '));
}

const [folder, ...slugs] = process.argv.slice(2);
if (!folder || !existsSync(folder)) { console.error('usage: node tools/sprites-3d/export-made.mjs <folder of the finished .glb files> [slug ...]'); process.exit(1); }
/** A flying thing as it is, at the size it has in the hand: the finished bodies are all 1.7 tall. */
function fly(folder, name) {
  const [from, slug] = FLY[name], file = readFileSync(join(folder, 'gear', `${from}.glb`)), n = file.readUInt32LE(12), doc = JSON.parse(file.toString('utf8', 20, 20 + n)), k = +(WHO[slug].tall / 1.7).toFixed(4);
  doc.nodes.push({ name, children: doc.scenes[0].nodes, scale: [k, k, k] }); doc.scenes[0].nodes = [doc.nodes.length - 1];
  let text = Buffer.from(JSON.stringify(doc)); text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 32)]);
  const head = Buffer.from(file.subarray(0, 20)); head.writeUInt32LE(20 + text.length + file.length - 20 - n, 8); head.writeUInt32LE(text.length, 12);
  mkdirSync(GEAR, { recursive: true }); writeFileSync(join(GEAR, `${name}.glb`), Buffer.concat([head, text, file.subarray(20 + n)]));
}

/** A thing the game draws by itself, in gear/ beside the bodies: file, whose export brings it along, and how wide, high and deep it is, u; it stands on its foot over the middle. */
const THINGS = { 'coach-door': { with: 'gang-doorwoman', size: [1.8, 2.4, 0.26] } };
async function thing(folder, name) {
  const { doc, read, image } = open(join(folder, `${name}.glb`)), pack = new Pack(), prim = doc.meshes[0].primitives[0], at = read(prim.attributes.POSITION), size = THINGS[name].size;
  for (let c = 0; c < 3; c++) {
    let lo = Infinity, hi = -Infinity; for (let k = c; k < at.length; k += 3) { lo = Math.min(lo, at[k]); hi = Math.max(hi, at[k]); }
    for (let k = c; k < at.length; k += 3) at[k] = ((at[k] - (c === 1 ? lo : (lo + hi) / 2)) / (hi - lo)) * size[c];
  }
  const attributes = { POSITION: pack.add(at, 'VEC3', { target: 34962, bounds: true }), NORMAL: pack.add(read(prim.attributes.NORMAL), 'VEC3', { target: 34962 }), TEXCOORD_0: pack.add(read(prim.attributes.TEXCOORD_0), 'VEC2', { target: 34962 }) };
  const indices = pack.add(Uint16Array.from(read(prim.indices)), 'SCALAR', { target: 34963 }), images = [{ bufferView: pack.view(await sharp(image(0)).resize(REST, REST).removeAlpha().jpeg({ quality: 88 }).toBuffer()), mimeType: 'image/jpeg' }];
  const out = { asset: { version: '2.0', generator: 'wizard-sim export-made.mjs' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name, mesh: 0 }], meshes: [{ primitives: [{ attributes, indices, material: 0 }] }], materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0 } }], textures: [{ source: 0 }], images, accessors: pack.accessors, bufferViews: pack.bufferViews, buffers: [{ byteLength: pack.size }] };
  writeFileSync(join(GEAR, `${name}.glb`), glb(out, pack)); console.log(name, `${prim.indices && read(prim.indices).length / 3} triangles`);
}

const list = slugs.length ? slugs : Object.keys(WHO);
for (const slug of list) await make(folder, slug);
for (const name of Object.keys(THINGS)) if (list.includes(THINGS[name].with)) await thing(folder, name);
for (const name of Object.keys(FLY)) if (list.includes(FLY[name][1])) fly(folder, name);
execFileSync(process.platform === 'win32' ? 'python' : 'python3', [join(HERE, 'strides.py'), ...list], { stdio: 'inherit' });

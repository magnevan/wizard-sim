import * as THREE from './three.min.js';
import { waterVertex, waterFragment, sheetVertex, sheetFragment, splashVertex, splashFragment } from './storm-sea.js';
import { bakeFoam, bakeWaves } from './waves.js';
// The game's camera: 46 degrees down, a 28 degree lens, 30 u of ground top to bottom. The floor is y 0, the wizards' middle is the origin.
const PW = 1920, PH = 1080, RAD = Math.PI / 180, DIST = 30 * Math.sin(46 * RAD) / (2 * Math.tan(14 * RAD)), WATER = -1.62, SPEED = 5;
const canvas = document.getElementById('sea');
const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
gl.outputColorSpace = THREE.LinearSRGBColorSpace;   // colours are written as they should look
const cam = new THREE.PerspectiveCamera(28, PW / PH, 1, 200);
cam.position.set(0, DIST * Math.sin(46 * RAD), DIST * Math.cos(46 * RAD)); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
const full = cam.clone(), scene = new THREE.Scene(); scene.background = new THREE.Color(0x0a3550);
/** The point under a pixel of the game's frame, on a level (y) or on an upright plane (z). */
function under(px, py, y, z) {
  const v = new THREE.Vector3(px / PW * 2 - 1, 1 - py / PH * 2, 0.5).unproject(full).sub(full.position);
  const k = z === undefined ? (y - full.position.y) / v.y : (z - full.position.z) / v.z;
  return v.multiplyScalar(k).add(full.position);
}
// ---- the place: outlines traced on a real frame, the frame itself laid back over them
const QUAY = [[1184, -160], [1186, 0], [1210, 200], [1236, 378], [1205, 405], [905, 405], [865, 437], [857, 652], [908, 694], [1222, 694], [1350, 778], [2300, 778], [2300, -160]];
const ISLET = [[-500, 177], [185, 177], [196, 212], [0, 655], [-120, 930], [-500, 930]];
const floor = (px) => px.map(([x, y]) => { const p = under(x, y, 0); return [p.x, p.z]; });
const quay = floor(QUAY), islet = floor(ISLET);
const posts = [[158, 191], [187, 214], [206, 270], [143, 467], [97, 586], [22, 716], [1177, 32], [1190, 118], [1200, 213], [1212, 318], [1336, 832], [1539, 851], [1741, 851]].map(([x, y]) => { const p = under(x, y, y > 800 ? WATER : -0.6); return [p.x, p.z]; });
const load = (u) => new Promise((ok, no) => new THREE.TextureLoader().load(u, ok, undefined, no));
const project = `varying vec4 vC; uniform mat4 uCam;`, frameVert = `${project} varying float vY; void main(){ vec4 q=modelMatrix*vec4(position,1.0); vY=q.y; vC=uCam*q; gl_Position=projectionMatrix*viewMatrix*q; }`;
const uCam = { value: new THREE.Matrix4().multiplyMatrices(full.projectionMatrix, full.matrixWorldInverse) };
function build(plate, mask) {
  for (const t of [plate, mask]) { t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; }
  const U = { uPlate: { value: plate }, uMask: { value: mask }, uCam };
  const mat = new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, vertexShader: frameVert, fragmentShader: `${project} varying float vY; uniform sampler2D uPlate; void main(){ vec3 c=texture2D(uPlate,vC.xy/vC.w*0.5+0.5).rgb; if(vY<-0.02&&c.g>c.r) c=vec3(0.13,0.13,0.27); gl_FragColor=vec4(c*smoothstep(-1.3,-1.0,vY)+vec3(0.03,0.12,0.2)*smoothstep(-1.0,-1.3,vY),1.0); }` });
  for (const ring of [quay, islet]) {
    const top = new THREE.ShapeGeometry(new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2);
    scene.add(new THREE.Mesh(top, mat));
    const v = [];
    ring.forEach(([x, z], i) => { const [a, b] = ring[(i + 1) % ring.length]; v.push(x, 0, z, a, 0, b, a, -3, b, x, 0, z, a, -3, b, x, -3, z); });
    const side = new THREE.BufferGeometry(); side.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); scene.add(new THREE.Mesh(side, mat));
  }
  // wizards and posts: cut out of the same frame, stood up at their own depth
  const cut = new THREE.ShaderMaterial({ uniforms: U, transparent: true, vertexShader: frameVert, fragmentShader: `${project} uniform sampler2D uPlate,uMask; void main(){ vec2 u=vC.xy/vC.w*0.5+0.5; float a=texture2D(uMask,u).r; if(a<0.3) discard; gl_FragColor=vec4(texture2D(uPlate,u).rgb,smoothstep(0.3,0.75,a)); }` });
  const stand = (x0, y0, x1, y1, base, y = 0) => {
    const z = under((x0 + x1) / 2, base, y).z, p = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([a, b]) => under(a, b, 0, z)), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 3, 1, 1, 3, 2].flatMap((i) => p[i].toArray()), 3));
    const m = new THREE.Mesh(g, cut); m.renderOrder = 5; scene.add(m);
  };
  stand(915, 385, 1005, 484, 494); stand(915, 480, 1005, 595, 584);
  for (const [a, b, c, d, e, y] of [[120, 118, 170, 196, 190, -.4], [150, 144, 200, 220, 214, -.4], [184, 212, 218, 276, 270, -.8], [104, 390, 160, 474, 467, -.8], [58, 506, 116, 592, 586, -.8], [0, 605, 48, 724, 716, -.8], [1158, -2, 1194, 38, 32, -.6], [1168, 48, 1204, 124, 118, -.6], [1180, 140, 1216, 218, 213, -.6], [1192, 244, 1230, 324, 318, -.6], [1186, 344, 1232, 424, 418, 0], [1234, 306, 1280, 386, 380, 0], [1218, 616, 1268, 702, 696, 0], [1312, 696, 1382, 838, 832, WATER], [1516, 772, 1576, 858, 851, WATER], [1714, 772, 1784, 858, 851, WATER]]) stand(a, b, c, d, e, y);
}
// ---- the shore's distance field, as the game keeps it (0..1 is -4..4 u)
const BOX = { x: -34, z: -32, w: 68, h: 60 }, N = [272, 240];
function shore() {
  const data = new Uint8Array(N[0] * N[1] * 4), rings = [quay, islet];
  for (let j = 0; j < N[1]; j++) for (let i = 0; i < N[0]; i++) {
    const x = BOX.x + (i + 0.5) / N[0] * BOX.w, z = BOX.z + (j + 0.5) / N[1] * BOX.h; let d = 4, inside = false;
    for (const r of rings) for (let k = 0, l = r.length - 1; k < r.length; l = k++) {
      const [ax, az] = r[k], [bx, bz] = r[l], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      d = Math.min(d, Math.hypot(x - ax - t * dx, z - az - t * dz));
      if ((az > z) !== (bz > z) && x < dx * (z - az) / dz + ax) inside = !inside;
    }
    if (inside) d = -d; else for (const [a, b] of posts) d = Math.min(d, Math.max(0.02, Math.hypot(x - a, z - b) - 0.3));
    data[(j * N[0] + i) * 4] = Math.round(Math.max(0, Math.min(1, d / 8 + 0.5)) * 255);
  }
  const t = new THREE.DataTexture(data, N[0], N[1]); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
const GO = new THREE.Vector2(0.78, 0.62).normalize(), along = ([x, z]) => x * GO.x + z * GO.y;
const LAND = along(quay[6]);
const U = { wSdf: { value: shore() }, wBox: { value: new THREE.Vector4(BOX.x, BOX.z, BOX.w, BOX.h) }, wGo: { value: GO }, wCrest: { value: 0 }, wPer: { value: 30 }, wCount: { value: 0 }, wLand: { value: LAND }, wMid: { value: -quay[6][0] * GO.y + quay[6][1] * GO.x },
  wStorm: { value: 1 }, wHigh: { value: 1 }, wWild: { value: 0.5 }, wTime: { value: 0 }, wCore: { value: new THREE.Vector2(-21, -7) }, wSun: { value: new THREE.Vector3(-0.72, 0.56, 0.42).normalize() }, wSpeed: { value: SPEED }, wReach: { value: 5 }, uPx: { value: 1000 } };
// noise baked once: 64 cells each way, 8 texels a cell, repeating. r: three octaves, g and b: one octave each
function bakeNoise() {
  const N = 512, L = 8, S = 64; let s = 99; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const grid = [0, 1, 2, 3].map(() => Float32Array.from({ length: 256 * 256 }, rnd));
  const at = (g, x, y, n) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, h = y - j; f = f * f * (3 - 2 * f); h = h * h * (3 - 2 * h); const a = i % n, b = (i + 1) % n, c = (j % n) * 256, d = ((j + 1) % n) * 256; return (g[c + a] * (1 - f) + g[c + b] * f) * (1 - h) + (g[d + a] * (1 - f) + g[d + b] * f) * h; };
  const d = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i / L, y = j / L, o = (j * N + i) * 4;
    d[o] = 255 * (0.6 * at(grid[0], x, y, S) + 0.27 * at(grid[1], x * 2, y * 2, S * 2) + 0.13 * at(grid[1], x * 4 % 256, y * 4 % 256, 256)); d[o + 1] = 255 * at(grid[2], x, y, S); d[o + 2] = 255 * at(grid[3], x, y, S); }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
U.wNoise = { value: bakeNoise() };
// ---- the open sea: two looping films of waves, big ones and chop, made here once (about half a second)
const bakeStart = performance.now();
for (const [k, o] of [['A', { size: 46, loop: 9.6, short: 2.6, long: 22, peak: 11, spread: 9, rms: 0.52, chop: 0.75, fold: 0.6, fade: 2.6, seed: 11 }], ['B', { size: 13, loop: 5.2, short: 0.5, long: 2.6, peak: 2.4, spread: 3, rms: 0.075, chop: 1, fold: 0.5, fade: 0.7, seed: 5 }]]) {
  const f = bakeWaves({ ...o, n: 128, frames: 48, go: [GO.x, GO.y] }), tex = (d) => { const t = new THREE.DataArrayTexture(d, f.n, f.n, f.frames); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  U['wMove' + k] = { value: tex(f.move) }; U['wSkin' + k] = { value: tex(f.skin) }; U['wFilm' + k] = { value: new THREE.Vector4(1 / f.size, f.frames, 1 / f.loop, f.moveBy) };
}
{ const t = new THREE.DataTexture(bakeFoam(), 512, 512); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; U.wFoam = { value: t }; U.wFoamLod = { value: 0 }; }
const bakeMs = performance.now() - bakeStart;
const water = new THREE.Mesh(new THREE.PlaneGeometry(BOX.w, BOX.h, 272, 240).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: U, vertexShader: waterVertex, fragmentShader: waterFragment, side: THREE.DoubleSide }));   // both sides: a crest can fold over itself
water.position.set(BOX.x + BOX.w / 2, WATER, BOX.z + BOX.h / 2); water.frustumCulled = false; water.renderOrder = 1; scene.add(water);   // after the floor, so what the floor hides isn't drawn
let reachTo;
// ---- the sheet: a grid over the quay, each point knowing how far the water came to reach it (from the nearest edge that faces the wave)
{
  const from = []; for (let k = 1; k <= 7; k++) { const [ax, az] = quay[k - 1], [bx, bz] = quay[k], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.35); for (let i = 0; i < n; i++) from.push([ax + (bx - ax) * i / n, az + (bz - az) * i / n]); }
  const back = (x, z) => { let far = 99, at = 0; for (const [ex, ez] of from) { const dx = x - ex, dz = z - ez, go = dx * GO.x + dz * GO.y, side = Math.abs(dz * GO.x - dx * GO.y), d = Math.max(go, 0) + 0.75 * side + (go < 0 ? -1.2 * go : 0); if (d < far) { far = d; at = along([ex, ez]); } } return [far, at]; };
  const pos = [], dist = [], cells = [], step = 0.4;
  for (let x = quay[7][0] - 0.4; x < 24; x += step) for (let z = -26; z < quay[11][1] + 0.4; z += step) {
    const q = [[x, z], [x + step, z], [x + step, z + step], [x, z + step]], b = q.map(([a, c]) => back(a, c)); const far = Math.min(...b.map((v) => v[0])); if (far < 19) cells.push({ q, b, far });
  }
  cells.sort((a, b) => a.far - b.far);      // nearest the edge first, so that only what the water can reach is drawn
  for (const { q, b } of cells) for (const i of [0, 2, 1, 0, 3, 2]) { pos.push(q[i][0], 0.03, q[i][1]); dist.push(...b[i]); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('aIn', new THREE.Float32BufferAttribute(dist, 2));
  // cut to the floor's outline with the shore field
  const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, vertexShader: sheetVertex, fragmentShader: sheetFragment.replace('void main(){', 'uniform sampler2D wSdf; uniform vec4 wBox; void main(){ if(texture2D(wSdf,(vP-wBox.xy)/wBox.zw).r>0.502) discard;') });
  const mesh = new THREE.Mesh(sg, m); mesh.renderOrder = 2; mesh.frustumCulled = false; scene.add(mesh);
  reachTo = (r) => { let n = 0; while (n < cells.length && cells[n].far < r) n++; sg.setDrawRange(0, n * 6); };
}
// ---- the splash, along the edges that face the wave
{
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), at = [], r = [], edges = [[1, 2], [2, 3], [3, 4], [5, 6], [6, 7], [4, 5]].map(([a, b]) => [quay[a], quay[b]]);
  for (const [a, b] of edges) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); let nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L; if (nx * GO.x + nz * GO.y > 0) { nx = -nx; nz = -nz; }
    for (let i = 0; i < L * 70; i++) { const t = rnd(); at.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, nx, nz); r.push(rnd(), rnd(), rnd(), rnd()); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(at.length / 4 * 3), 3)); g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 4)); g.setAttribute('aRnd', new THREE.Float32BufferAttribute(r, 4));
  const p = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, vertexShader: splashVertex, fragmentShader: splashFragment })); p.frustumCulled = false; p.renderOrder = 4; scene.add(p);
}
// ---- the clock outside the shader: it alone says where the wave is
export const state = { wild: 1, high: 1, reach: 5, every: 6, storm: 1, stormTo: 1, beat: 0.35, count: 0, time: 0, slow: 1, paused: false };
export function advance(dt) {
  state.time += dt; state.beat += dt / state.every; while (state.beat >= 1) { state.beat -= 1; state.count++; }
  state.storm += Math.max(-dt / 3, Math.min(dt / 3, state.stormTo - state.storm));
}
export function draw() {
  U.wPer.value = state.every * SPEED; U.wCount.value = state.count;
  U.wCrest.value = LAND + (state.beat - 0.7) * state.every * SPEED;   // it lands seven tenths into each beat
  U.wStorm.value = state.storm; U.wWild.value = state.wild; U.wHigh.value = state.high; U.wReach.value = state.reach; reachTo(state.storm > 0.1 ? state.reach * 1.55 : 0); U.wTime.value = state.time;
  gl.render(scene, cam);
}
export function size(w, h, dpr) {
  gl.setPixelRatio(dpr); gl.setSize(w, h, false);
  const a = Math.min(w / h, PW / PH), vw = PH * a, x = Math.max(0, Math.min(PW - vw, 905 - vw / 2));   // a tall screen keeps the height and loses the sides
  cam.setViewOffset(PW, PH, x, 0, vw, PH); U.uPx.value = h * dpr / (2 * Math.tan(14 * RAD)); U.wFoamLod.value = Math.max(0, Math.log2(64 * DIST / U.uPx.value));   // the bubble picture has 64 dots a u: blur it where the screen has fewer
}
export const ready = Promise.all([load('./plate.jpg'), load('./mask.png')]).then(([p, m]) => build(p, m));
export { bakeMs, gl, U, scene, cam, water };

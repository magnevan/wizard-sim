/**
 * The grey ice room, drawn (sim ice.ts): the bay as one sheet over the floor (white ice, teal water, your own ice as pale
 * patches that crack as they run out), a stone lip round the land, the cold store with the breath it lets out, and the
 * swimmers up to their chests. All of it is read from w.ice and the floor's live cells, so a rollback needs nothing undone.
 * Each frame touches only the cells that are lit or were a frame ago, never the bay's.
 */
import * as THREE from 'three';
import type { Glow } from './fx/lights';
import { ICE, ICE_PHASE, IS, KIND, LAND, MAX_SEATS, SURF, T, afloat, dunkLeft, gustFront, gustTell, workAdd, type World } from '@wizard-sim/sim';
import type { BodyFx } from './fx/infusion';
import { sceneX, sceneZ } from './scene-map';

/** How far a goblin and a wizard sink, u, how much they bob and how often a second. */
const SINK_FOE = 0.62, SINK_WIZ = 0.95, BOB = 0.07, BOBS = 1.1;
/** Up the screen the sheet lies over the floor, u, and the lip's height and width. */
const OVER = 0.05, LIP_H = 0.16, LIP_W = 0.4;
/** The breath's height, u. */
const WALL_H = 3.4;

/** Noise, and the lines of a broken sheet. */
export const CRACKS = /* glsl */`
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h22(vec2 p) { return vec2(h21(p), h21(p + 17.3)); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
/** Distance to the nearest crack of a broken sheet, in cells. */
float cracks(vec2 p) {
  vec2 n = floor(p), f = fract(p); float a = 8., b = 8.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)), r = g + .15 + .7 * h22(n + g) - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  return sqrt(b) - sqrt(a);
}
`;
const HEAD = /* glsl */`
uniform sampler2D uCells; uniform vec4 uRoom; uniform float uOpen, uCrack, uTime; uniform vec4 uLand[${LAND.length}];
varying vec2 vSim;
${CRACKS}float landSd(vec2 p) { float d = 1e3; for (int i = 0; i < ${LAND.length}; i++) { vec2 c = (uLand[i].xy + uLand[i].zw) * .5, q = abs(p - c) - (uLand[i].zw - uLand[i].xy) * .5; d = min(d, length(max(q, 0.)) + min(max(q.x, q.y), 0.)); } return d; }
vec2 cellsAt(vec2 p) { return texture2D(uCells, (p - uRoom.xy) / uRoom.zw).rg; }
/** The bay's colour at p. */
vec3 bayColour(vec2 p, out float rough) {
  // each cell's edge wanders a little, so a patch reads as round
  vec2 at = cellsAt(p + (vec2(vnoise(p * 2.3), vnoise(p * 2.3 + 40.)) - .5) * .35);
  float floe = smoothstep(.28, .42, at.r), hole = smoothstep(.3, .45, at.g);
  float ice = mix(1. - hole, floe, uOpen);
  // a darker band under the ice's south edge gives it a thickness
  vec2 up = cellsAt(p - vec2(0., .28));
  float upIce = mix(1. - smoothstep(.3, .45, up.g), smoothstep(.28, .42, up.r), uOpen);
  // two turned layers, so the noise's own grid never shows as squares
  vec2 pa = mat2(.8, .6, -.6, .8) * p, pb = mat2(.28, -.96, .96, .28) * p;
  float w2 = vnoise(pb * 1.1 - vec2(uTime * .3, uTime * .42)), w1 = vnoise(pa * .55 + vec2(uTime * .35, uTime * .2)) * .55 + w2 * .45;
  vec3 water = mix(vec3(.012, .13, .165), vec3(.03, .30, .33), w1);
  water += vec3(.16, .27, .27) * smoothstep(.8, .95, vnoise(p * vec2(1.2, 3.4) - vec2(uTime * .4, uTime * .3)) * .6 + w1 * .45) * .7;
  water = mix(water, vec3(.30, .60, .62), (1. - smoothstep(.0, .35, landSd(p) + .1 * w2)) * .6);
  water = mix(water, vec3(.20, .47, .55), upIce * (1. - ice) * .85);
  // old sheet: broad drifts of snow and a few long lines; your own: clearer and bluer
  float drift = vnoise(p * .22) * .6 + vnoise(p * .9) * .4;
  vec3 sheet = mix(vec3(.56, .69, .77), vec3(.86, .92, .95), smoothstep(.3, .68, drift));
  sheet = mix(sheet, vec3(.42, .60, .70), (1. - smoothstep(.0, .035, cracks(p * .16))) * .55);
  vec3 own = mix(vec3(.55, .80, .90), vec3(.82, .95, 1.), vnoise(p * 1.7));
  vec3 iceCol = mix(sheet, own, uOpen);
  // giving way: cracks spread as its time runs out (the texture holds how much is left)
  float going = max(uCrack, uOpen * (1. - smoothstep(.45, .98, at.r)));
  float c = cracks(p * mix(.42, 1.1, uOpen));
  iceCol = mix(iceCol, vec3(.03, .22, .28), (1. - smoothstep(going * .05, going * .13 + .001, c)) * step(.02, going));
  rough = mix(.35, .7, ice);
  return mix(water, iceCol, ice);
}`;

export const WALL_FRAG = /* glsl */`
varying vec2 vUv; varying vec3 vP; uniform float uK, uTime;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
void main() {
  float n = vnoise(vP.xz * .55 + vec2(0., uTime * 2.)) * .6 + vnoise(vec2(vP.x * 1.7 + uTime * 3., vP.y * 2.2 + vP.z)) * .4;
  float a = uK * smoothstep(0., .35, vUv.y) * smoothstep(1., .1, vUv.y + (n - .5) * .7) * (.45 + .55 * n);
  gl_FragColor = vec4(vec3(.93, .98, 1.), a);
}`;

/** The mist on the ground: a ragged front with streaks blown back from it, gone 14 u behind. */
export const TRAIL_FRAG = /* glsl */`
varying vec2 vR; uniform float uK, uTime, uR;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
void main() {
  float r = length(vR), a = atan(vR.x, vR.y) + (vnoise(vR * .22) - .5) * .16, streak = vnoise(vec2(a * 22., r * .3 - uTime * 3.)) * .6 + vnoise(vec2(a * 55., r * .5 - uTime * 5.)) * .4;
  float back = uR - r - streak * 3.;
  // a colder band at the front, so it shows on the white ice as well as on the stone
  float cold = 1. - smoothstep(1.5, 5., back);
  gl_FragColor = vec4(mix(vec3(.93, .98, 1.), vec3(.36, .66, .85), cold), uK * smoothstep(0., 1.8, back) * (1. - smoothstep(2., 14., back)) * (.35 + .65 * smoothstep(.3, .7, streak)));
}`;

/** The wind down the quay: thin streaks that run with it, fading at the quay's edges. */
export const WIND_FRAG = /* glsl */`
varying vec2 vUv; varying vec3 vP; uniform float uK, uTime;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
void main() {
  float x = vP.x + .7 * sin(vP.z * .16 + uTime * .5);
  float n = vnoise(vec2(x * 3.1, vP.z * .17 - uTime * 2.4)) * .65 + vnoise(vec2(x * 7.3 + 9., vP.z * .3 - uTime * 4.)) * .35;
  float a = smoothstep(.62, .82, n) * smoothstep(0., .08, vUv.x) * smoothstep(1., .92, vUv.x);
  gl_FragColor = vec4(vec3(.9, .97, 1.), uK * a);
}`;

const EMBER = new THREE.Color(0xff8a3c);
const stone = (c: number): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 });

/** A body in the water is drawn sunk in it: only drawn, the sim has it on the floor. */
export function iceBodyFx(w: World, i: number, now: number): BodyFx | null {
  if (!w.ice || !w.ice.wetT[i] || w.bodies.frozen[i] || w.bodies.kind[i] === KIND.none || !(i < MAX_SEATS || afloat(w, i))) return null;
  const n = w.ice.wetT[i], left = i < MAX_SEATS ? dunkLeft(w, i) : 99, k = Math.max(0, Math.min(1, n / 8, left / 10));
  return { lift: -k * ((i < MAX_SEATS ? SINK_WIZ : SINK_FOE) + BOB * Math.sin((now / 1000) * Math.PI * 2 * BOBS + i)), lean: 0, away: [1, 0], flash: 0 };
}

export class IceView {
  private group = new THREE.Group();
  private cells: THREE.DataTexture;
  private painted: number[] = [];
  private u = {
    uCells: { value: null as THREE.Texture | null }, uRoom: { value: new THREE.Vector4() }, uOpen: { value: 0 }, uCrack: { value: 0 }, uTime: { value: 0 },
    uLand: { value: LAND.map((r) => new THREE.Vector4(...r)) },
  };
  private breath = { uK: { value: 0 }, uTime: { value: 0 }, uR: { value: 0 } };
  private windU = { uK: { value: 0 }, uTime: { value: 0 } };
  private wind: THREE.Mesh;
  private gem: THREE.Mesh;
  private shutters: THREE.Mesh[] = [];
  private wall: THREE.Mesh;
  private trail: THREE.Mesh;
  private crystal = new THREE.MeshStandardMaterial({ color: 0x9fe6ff, roughness: 0.2, flatShading: true, emissive: 0x3f9fc4 });
  private lightAt = new THREE.Vector3();

  constructor(parent: THREE.Object3D, w: World, private readonly glow: Glow) {
    const d = w.dims, px = new Uint8Array(d.gw * d.gh * 4);
    this.cells = new THREE.DataTexture(px, d.gw, d.gh, THREE.RGBAFormat);
    this.cells.magFilter = this.cells.minFilter = THREE.LinearFilter;
    this.cells.needsUpdate = true;
    this.u.uCells.value = this.cells;
    this.u.uRoom.value.set(-d.w / 2, -d.h / 2, d.w, d.h);
    const north = -d.h / 2 - 20, south = d.h / 2 + 20;
    // one sheet carried on past the room, so its edge never shows; the land is cut out of it in the shader
    this.u.uLand.value[0].set(LAND[0][0], -999, 999, 999);
    // in 4 u squares: over one great quad, depth and place drift enough to let the floor through
    const g = new THREE.PlaneGeometry(d.w + 60, south - north, Math.round((d.w + 60) / 4), Math.round((south - north) / 4)).rotateX(-Math.PI / 2).translate(sceneX(0), OVER, sceneZ(0));
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.6 });
    const shift = `vec2(${(-sceneX(0)).toFixed(3)}, ${(-sceneZ(0)).toFixed(3)})`;
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSim;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvSim = position.xz + ${shift};`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}`)
        .replace('#include <color_fragment>', '#include <color_fragment>\nif (landSd(vSim) < 0.) discard;\nfloat bayRough; diffuseColor.rgb = bayColour(vSim, bayRough);')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = bayRough;');
    };
    const sheet = new THREE.Mesh(g, mat);
    sheet.receiveShadow = true;
    this.group.add(sheet);

    // plain ground carried on past the quay, under the store and to the camera's edge
    const yard = new THREE.Mesh(new THREE.PlaneGeometry(d.w, south - north).rotateX(-Math.PI / 2).translate(sceneX(LAND[0][0] + d.w / 2), -0.06, sceneZ(0)), stone(0x9a8d72));
    yard.receiveShadow = true;
    this.group.add(yard);

    // a pale stone lip round the land
    const lip = stone(0xc9bfa6), add = (x0: number, y0: number, x1: number, y1: number): void => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, LIP_H, y1 - y0).translate(sceneX((x0 + x1) / 2), LIP_H / 2, sceneZ((y0 + y1) / 2)), lip);
      m.castShadow = m.receiveShadow = true; this.group.add(m);
    };
    const [q, c, i] = LAND, L = LIP_W;
    add(q[0], north, q[0] + L, c[1] + L); add(q[0], c[3] - L, q[0] + L, south);
    add(c[0], c[1], q[0], c[1] + L); add(c[0], c[3] - L, q[0], c[3]); add(c[0], c[1] + L, c[0] + L, c[3] - L);
    add(i[0], i[1], i[2], i[1] + L); add(i[0], i[3] - L, i[2], i[3]); add(i[0], i[1] + L, i[0] + L, i[3] - L); add(i[2] - L, i[1] + L, i[2], i[3] - L);

    // the cold store: a grey vault with its doors gone, and the crystal inside
    const [bx, by] = ICE.breath, block = stone(0x8d9096), dark = new THREE.MeshBasicMaterial({ color: 0x0b2530 });
    const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, m: THREE.Material): void => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz).translate(sceneX(x), z + sy / 2, sceneZ(y)), m); b.castShadow = b.receiveShadow = true; this.group.add(b); };
    box(bx - 3.6, by + 1, 0, 3.6, 4.6, 5, block); box(bx + 3.6, by + 1, 0, 3.6, 4.6, 5, block); box(bx, by + 1, 3.5, 3.7, 1.1, 5, block); box(bx, by + 0.2, 0, 3.6, 3.5, 2, dark);
    const gem = this.gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.75).scale(1, 1.7, 1), this.crystal);
    gem.position.set(sceneX(ICE.crystal[0]), 1.5, sceneZ(ICE.crystal[1] - 0.6));
    this.lightAt.set(sceneX(bx), 2, sceneZ(by + 4));
    this.group.add(gem);
    // its shutters, drawn back beside the doorway until somebody hauls them to
    for (const side of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(1.8, 3.4, 0.25).translate(0, 1.7, sceneZ(by + 3.7)), stone(0x5b4a38)); m.castShadow = true; m.userData.side = side; m.userData.x = sceneX(bx); this.shutters.push(m); this.group.add(m); }
    const [qx0, qy0, qx1, qy1] = LAND[0];
    this.wind = new THREE.Mesh(new THREE.PlaneGeometry(qx1 - qx0 - 8, qy1 - qy0 + 10).rotateX(-Math.PI / 2).translate(sceneX((qx0 + qx1 - 8) / 2), 0.5, sceneZ((qy0 + qy1) / 2)), new THREE.ShaderMaterial({
      uniforms: this.windU, transparent: true, depthWrite: false, fragmentShader: WIND_FRAG,
      vertexShader: 'varying vec2 vUv; varying vec3 vP; void main() { vUv = uv; vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    }));
    this.wind.renderOrder = 4;
    this.group.add(this.wind);

    // the breath: a low white wall running out over everything, and the mist it drags behind it
    this.wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, WALL_H, 96, 1, true).translate(0, WALL_H / 2, 0), new THREE.ShaderMaterial({
      uniforms: this.breath, transparent: true, depthWrite: false, side: THREE.DoubleSide, fragmentShader: WALL_FRAG,
      vertexShader: 'varying vec2 vUv; varying vec3 vP; void main() { vUv = uv; vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    }));
    this.trail = new THREE.Mesh(new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: this.breath, transparent: true, depthWrite: false, fragmentShader: TRAIL_FRAG,
      vertexShader: 'varying vec2 vR; void main() { vec4 p = modelMatrix * vec4(position, 1.); vR = p.xz - modelMatrix[3].xz; gl_Position = projectionMatrix * viewMatrix * p; }',
    }));
    for (const m of [this.wall, this.trail]) { m.position.set(sceneX(bx), 0.08, sceneZ(by)); m.frustumCulled = false; m.renderOrder = 5; this.group.add(m); }
    parent.add(this.group);
  }

  sync(w: World, alpha: number): void {
    const st = w.ice!.state, s = w.surf, px = this.cells.image.data as Uint8Array, t = (w.clock[0] + alpha) / 60;
    this.group.visible = true;
    let changed = false;
    const put = (c: number): void => {
      const k = s.kind[c], r = k === SURF.floe ? 110 + Math.round(145 * Math.min(1, s.life[c] / T(ICE.fails))) : 0, g = k === SURF.hole ? 255 : 0;
      if (px[c * 4] !== r || px[c * 4 + 1] !== g) { px[c * 4] = r; px[c * 4 + 1] = g; changed = true; }
    };
    workAdd('bay drawn cells', this.painted.length + w.live.n);
    for (const c of this.painted) put(c);
    this.painted.length = 0;
    for (let k = 0; k < w.live.n; k++) { put(w.live.cells[k]); this.painted.push(w.live.cells[k]); }
    if (changed) this.cells.needsUpdate = true;
    this.u.uTime.value = this.breath.uTime.value = this.windU.uTime.value = t;
    this.u.uOpen.value = st[IS.open];
    this.u.uCrack.value = st[IS.phase] === ICE_PHASE.crack ? Math.min(1, st[IS.since] / T(ICE.cracks)) : 0;
    const front = gustFront(w), tell = gustTell(w), run = front ? front[1] : 0;
    const quiet = st[IS.phase] > ICE_PHASE.store || st[IS.gust] > T(ICE.gustEvery);
    // three casts of Fire shrink the crystal and take its glare, one by one
    const wild = st[IS.phase] === ICE_PHASE.quay, warm = wild ? st[IS.heat] / ICE.casts : 1, shut = st[IS.haul] / T(ICE.haul);
    this.wind.visible = wild; this.windU.uK.value = 0.55 - 0.25 * warm;
    for (const m of this.shutters) m.position.x = m.userData.x + m.userData.side * (2.8 - 1.9 * Math.min(1, shut));
    this.gem.scale.setScalar(1 - 0.5 * warm);
    this.crystal.emissive.setHex(0x3f9fc4).lerp(EMBER, wild ? warm * 0.8 : 0);
    this.glow(this.lightAt, 0x9fe6ff, quiet ? 6 : 12 + 70 * tell, 18, 1.4);
    this.crystal.emissiveIntensity = quiet ? 0.5 : 0.8 + 2 * tell;
    // before it comes, the doorway fills with white; then it goes out over the bay
    const r = front ? Math.max(3, run) : 1.5 + 4 * tell, k = front ? Math.max(0, 1 - run / 75) : tell;
    this.wall.visible = this.trail.visible = !!front || tell > 0;
    this.wall.scale.set(r, front ? 1 : 0.5 + 0.5 * tell, r); this.trail.scale.set(r, 1, r); this.breath.uR.value = r;
    this.breath.uK.value = front ? 0.35 + 0.65 * k : 0.8 * tell;
  }

  hide(): void { this.group.visible = false; }
}

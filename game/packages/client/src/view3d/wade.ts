/**
 * Rivers and lakes one can wade (sim wade.ts), drawn: a body in the water sinks into it by how deep it stands there, with
 * rings running out round it, and the ice that Cold lays on it is a pale sheet with a thick edge that cracks as its time runs
 * out; on a river it cracks along its plates and goes to pieces that drift (sim rafts.ts). The ice is read from the floor's live cells, so a rollback needs nothing undone, and only the cells near the camera are drawn.
 */
import * as THREE from 'three';
import { CELL, KIND, MAX_BODIES, RAFT_FINE, RAFT_WORN, SURF, T, WADE, alive, cellAt, raftLeft, wadeAt, workAdd, type Rafts, type World } from '@wizard-sim/sim';
import { currentAt } from '../world/kit-river';
import { moodLit } from '../world/mood';
import { CRACKS } from './ice';
import { sceneX, sceneZ } from './scene-map';

/** u a wizard and a goblin sink where it is deepest; how much they bob; and how fast a body goes up or down in it, u/s (over a fall, up a bank). */
const SINK = { wizard: 1.15, foe: 0.75 }, BOB = 0.05, RISES = 6;
/** u in a frame that is no step but a blink. */
const JUMP = 1.5;
/** The farthest from a fall's lip, u, that its sheet meets the lower water. */
const POUR = 4.5;
/** The ice drawn: u that a bank stands over its water, cells along a side of the square round the camera, u it lies over the water, and s it takes to form and to go. */
const BANK = 0.9, SPAN = 144, OVER = 0.09, FORMS = 0.25;
/** Of the ice's time, the last s in which it cracks. */
const FAILS = 4;

/** The drifting pieces: u of ice over and under the water, the sides each is drawn with, how far the water washes round it, and the most sides in all. */
const SLAB = { over: 0.13, under: 0.3 }, SIDES = 44, WASH = 0.42, CORNERS = 40 * SIDES;

const ICE_HEAD = /* glsl */`
uniform sampler2D uCells; uniform vec4 uWin; uniform vec2 uCorner; varying vec2 vAt;
${CRACKS}
// how far p is from the edge of its plate: the plates are the sim's (rafts.ts hash, plateOf)
uint plateHash(ivec2 p) { uint h = (uint(p.x) * 0x27d4eb2du) ^ (uint(p.y) * 0x165667b1u); h = (h ^ (h >> 15)) * 0x2c1b3c6du; return h ^ (h >> 12); }
float plateEdge(vec2 p) {
  vec2 q = p / ${WADE.plate.toFixed(2)}; ivec2 b = ivec2(floor(q)); vec2 one = vec2(9.), near[9]; float best = 99.;
  for (int k = 0; k < 9; k++) { ivec2 at = b + ivec2(k % 3 - 1, k / 3 - 1); uint h = plateHash(at); near[k] = vec2(at) + .15 + .7 * vec2(float(h & 1023u), float((h >> 10) & 1023u)) / 1024. - q; float d = dot(near[k], near[k]); if (d < best) { best = d; one = near[k]; } }
  float edge = 9.;
  for (int k = 0; k < 9; k++) { vec2 to = near[k] - one; if (dot(to, to) > 1e-5) edge = min(edge, dot(.5 * (one + near[k]), normalize(to))); }
  return edge * ${WADE.plate.toFixed(2)};
}
vec3 cellsAt(vec2 p) { return texture2D(uCells, (p - uWin.xy) / uWin.zw).rgb; }
vec2 wander(vec2 p) { return (vec2(vnoise(p * 1.9), vnoise(p * 1.9 + 40.)) - .5) * .5 + (vec2(vnoise(p * 5.), vnoise(p * 5. + 40.)) - .5) * .14; }`;
const ICE_COLOUR = (laid: string, end: string): string => /* glsl */`
${laid}
vec2 bend = (vec2(vnoise(vAt * 1.3 + 5.), vnoise(vAt * 1.3 + 60.)) - .5) * .45;
float line = cracks((vAt + bend) * .62 + 3.), far = vnoise(mat2(.8, .6, -.6, .8) * vAt * .4) * .5 + vnoise(mat2(.28, -.96, .96, .28) * vAt * .9 + 20.) * .35 + vnoise(mat2(.6, .8, -.8, .6) * vAt * 3.7) * .15;
// (far bluer than it is to look, as the harbor's floes are: golden light turns white to cream)
vec2 fa = mat2(.8, .6, -.6, .8) * vAt + bend * .7, fb = mat2(.28, -.96, .96, .28) * vAt + bend.yx * .7;
vec3 ic = mix(vec3(.05, .29, .74), vec3(.13, .43, .98), smoothstep(.25, .75, far));
// frost: fine feathers lying two ways, thick in places and gathered at the rim
float way = smoothstep(.4, .6, vnoise(vAt * .45 + 50.)), feather = mix(vnoise(fa * vec2(1.1, 9.)) * .6 + vnoise(fa * vec2(2.6, 21.)) * .4, vnoise(fb * vec2(1.1, 9.)) * .6 + vnoise(fb * vec2(2.6, 21.)) * .4, way);
ic = mix(ic, vec3(.27, .64, 1.45), smoothstep(.44, .66, feather + .5 * (vnoise(vAt * .7 + 9.) - .5) + .3 * (1. - smoothstep(.5, .95, icy))) * .62);
ic = mix(ic, vec3(.32, .72, 1.6), (1. - smoothstep(.0, .025, cracks((vAt + bend * 1.6) * .27 + 9.))) * .5 * smoothstep(.35, .6, vnoise(vAt * .6 + 30.)));
ic = mix(ic, vec3(.36, .78, 1.7), (1. - smoothstep(.44, .60, icy)) * .85);        // a pale rim
${end}
diffuseColor.rgb = ic;`;

const SHEET = ICE_COLOUR(`vec2 ip = vAt + wander(vAt); vec3 cl = cellsAt(ip);
float icy = cl.r, south = cellsAt(ip + vec2(0., .2)).r, going = 1. - cl.g / max(cl.r, .01);
if (icy < .42) discard;`, `ic = mix(ic, mix(vec3(.01, .09, .26), vec3(.03, .22, .52), smoothstep(.0, .42, south)), 1. - smoothstep(.40, .46, south));             // its side, towards the camera
ic = mix(ic, vec3(.01, .10, .20), (1. - smoothstep(going * .02, going * .07 + .001, line * (.6 + .8 * vnoise(vAt * 2.1 + 8.)))) * step(.03, going) * .85);
float wear = cl.b; for (int k = 0; k < 4; k++) wear = max(wear, cellsAt(vAt + .7 * vec2(k < 2 ? 1. : -1., k % 2 == 0 ? 1. : -1.)).b);
float worn = smoothstep(.25, 1., wear), gap = plateEdge(vAt - uCorner + bend * .4) / (.45 + 1.1 * vnoise(vAt * 1.1 + 70.));
ic = mix(ic, vec3(.01, .10, .20), (1. - smoothstep(.02 + .07 * worn, .05 + .10 * worn, gap)) * step(.01, worn) * (.5 + .5 * worn));`);
/** A drifting piece: `vRim` runs from 1 in its middle to 0 at its edge, and under 0 down its side; `vWet` is 0 where no water is drawn, under a bridge. */
const PIECE = ICE_COLOUR('if (vWet < .5) discard; float icy = .42 + .5 * smoothstep(0., .08 + .42 * vnoise(vAt * 2.3 + 11.), vRim + .16 * (vnoise(vAt * 6.) - .5));', 'ic = mix(ic, mix(vec3(.05, .30, .62), vec3(.01, .09, .26), clamp(-vRim, 0., 1.)), step(vRim, -.001));');

export class WadeView {
  private readonly px = new Uint8Array(SPAN * SPAN * 4);
  private readonly laid = new Uint8Array(SPAN * SPAN);
  private readonly tex = new THREE.DataTexture(this.px, SPAN, SPAN, THREE.RGBAFormat);
  private readonly win = { value: new THREE.Vector4(0, 0, SPAN * CELL, SPAN * CELL) };
  private readonly ice: THREE.InstancedMesh;
  private readonly pieces: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly wash: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly raw = new Float64Array(SIDES); private readonly rim = new Float64Array(SIDES);
  private readonly corner = { value: new THREE.Vector2() };
  private readonly rings: THREE.InstancedMesh;
  private readonly ringAt: THREE.InstancedBufferAttribute;
  private readonly time = { value: 0 };
  /** How much of each cell's ice stands, 0..1: it forms and goes over FORMS s. */
  private readonly stands = new Map<number, number>();
  private readonly levels = new Map<number, number>();
  private readonly surface = new Float64Array(MAX_BODIES);
  /** The height each body was last drawn at, NaN out of the water. */
  private readonly height = new Float64Array(MAX_BODIES).fill(NaN);
  private readonly wet = new Float32Array(MAX_BODIES);
  /** Where each body was last drawn, and whether it was this frame: one that is gone, or has blinked, starts afresh. */
  private readonly lastX = new Float64Array(MAX_BODIES); private readonly lastY = new Float64Array(MAX_BODIES); private readonly here = new Uint8Array(MAX_BODIES);
  /** The water's height at each drifting piece. */
  private readonly afloat = new Float64Array(CORNERS / SIDES);
  private dt = 0;
  private loaded = NaN;
  private was = 0;

  /** `level`: the floors' height (u) at a sim point, without the banks. */
  constructor(private readonly scene: THREE.Object3D, private readonly level: (x: number, y: number) => number) {
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter;
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.38 }), shared = { uCells: { value: this.tex }, uWin: this.win, uCorner: this.corner };
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, shared);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (instanceMatrix * vec4(position, 1.)).xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${ICE_HEAD}`).replace('#include <color_fragment>', `#include <color_fragment>\n${SHEET}`);
    };
    mat.customProgramCacheKey = () => 'wade-ice';
    moodLit(mat);
    this.ice = new THREE.InstancedMesh(new THREE.PlaneGeometry(CELL, CELL).rotateX(-Math.PI / 2), mat, SPAN * SPAN);
    this.ice.receiveShadow = true;
    const slab = new THREE.MeshStandardMaterial({ roughness: 0.38 }), geo = new THREE.BufferGeometry();
    slab.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, shared);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aIce; attribute float aWet; varying vec2 vAt; varying float vRim, vWet;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = aIce.xy; vRim = aIce.z; vWet = aWet;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vRim, vWet;\n${ICE_HEAD}`).replace('#include <color_fragment>', `#include <color_fragment>\n${PIECE}`);
    };
    slab.customProgramCacheKey = () => 'wade-piece';
    moodLit(slab);
    // (per edge of a piece: its share of the top, and the side below it)
    for (const name of ['position', 'normal', 'aIce']) geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(CORNERS * 27), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aWet', new THREE.BufferAttribute(new Float32Array(CORNERS * 9), 1).setUsage(THREE.DynamicDrawUsage));
    this.pieces = new THREE.Mesh(geo, slab);
    this.pieces.receiveShadow = true;
    const lapped = new THREE.BufferGeometry();
    for (const name of ['position', 'aWash']) lapped.setAttribute(name, new THREE.BufferAttribute(new Float32Array(CORNERS * 18), 3).setUsage(THREE.DynamicDrawUsage));
    // (dark right at the ice, then a broken line of foam)
    this.wash = new THREE.Mesh(lapped, new THREE.ShaderMaterial({
      uniforms: { uTime: this.time }, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec3 aWash; varying vec3 vW; varying vec2 vAt; void main() { vW = aWash; vAt = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uTime; varying vec3 vW; varying vec2 vAt;\n${CRACKS}
void main() {
  float t = vW.x + (vnoise(vAt * 3.1 + vW.z + uTime * .5) - .5) * .5, broken = smoothstep(.42, .7, vnoise(vAt * 2.2 + vW.z - uTime * .35));
  float foam = (1. - smoothstep(.07, .2, abs(t - .3))) * broken * .65, dark = (1. - smoothstep(.0, .75, vW.x)) * .5;
  float a = (foam + dark * (1. - foam)) * vW.y * (1. - smoothstep(.8, 1., vW.x));
  gl_FragColor = vec4(mix(vec3(.02, .16, .2), vec3(.86, .95, .97), foam / max(foam + dark * (1. - foam), .001)), a);
}`,
    }));
    this.wash.renderOrder = 2;
    const ring = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.ringAt = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BODIES * 2), 2);
    ring.setAttribute('aRing', this.ringAt);
    // (each ring wanders, and gives way where the last one was, so it reads as water stirred and not as a mark)
    this.rings = new THREE.InstancedMesh(ring, new THREE.ShaderMaterial({
      uniforms: { uTime: this.time }, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec2 aRing; varying vec2 vP, vR; void main() { vP = position.xz * 2.; vR = aRing; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uTime; varying vec2 vP, vR;\n${CRACKS}
void main() {
  float r = length(vP) + (vnoise(vP * 3. + vR.y * 7.) - .5) * .16, a = 0.;
  for (int k = 0; k < 2; k++) { float u = fract(uTime * .8 + vR.y + float(k) * .5), at = .3 + .62 * u; a += (1. - smoothstep(.015, .05 + .03 * u, abs(r - at))) * (1. - u) * .55; }
  a += (1. - smoothstep(.02, .1, abs(r - .3))) * .5;
  a *= .55 + .7 * vnoise(vP * 5. + vec2(uTime * .7, vR.y * 9.));
  gl_FragColor = vec4(vec3(.86, .95, .97), a * vR.x * (1. - smoothstep(.8, 1., length(vP))));
}`,
    }), MAX_BODIES);
    this.rings.renderOrder = 2;
    for (const m of [this.ice, this.rings]) { m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); }
    for (const m of [this.ice, this.rings, this.pieces, this.wash]) { m.frustumCulled = false; scene.add(m); }
  }

  /** Before the bodies are placed. `loaded`: which scene stands there. */
  begin(w: World, alpha: number, loaded: number): void {
    if (loaded !== this.loaded) { this.loaded = loaded; this.hide(); }
    const t = (w.clock[0] + alpha) / 60;
    this.dt = Math.max(0, Math.min(0.1, t - this.was)); this.was = this.time.value = t;
    this.wet.fill(0);
    for (let i = 0; i < MAX_BODIES; i++) if (!this.here[i]) this.height[i] = NaN;
    this.here.fill(0);
  }

  /** The scene's height of the water's face at (x, y). */
  faceAt(w: World, x: number, y: number): number { return this.levelOf(w, cellAt(w, x, y)); }
  /** Where body `i`, over ground `h` high at sim (x, y), is drawn. */
  sinks(w: World, i: number, x: number, y: number, h: number): number {
    const deep = wadeAt(w, x, y), b = w.bodies, was = Math.hypot(x - this.lastX[i], y - this.lastY[i]) > JUMP ? NaN : this.height[i];
    this.lastX[i] = x; this.lastY[i] = y; this.here[i] = 1;
    if (!deep) {
      // (up out of the water it comes over the bank, or onto the ice; then it stands on the ground as ever)
      const c = cellAt(w, x, y), on = c >= 0 && w.terrain.depth[c] ? Math.max(h, this.levelOf(w, c) + (w.surf.kind[c] === SURF.floe ? OVER : SLAB.over)) : h, to = was === was ? Math.min(on, was + RISES * this.dt) : on;
      this.height[i] = to < on - 0.02 ? to : NaN;
      return to;
    }
    const surface = this.levelOf(w, cellAt(w, x, y)) + this.pour(w, x, y), low = surface - (b.kind[i] === KIND.wizard ? SINK.wizard : SINK.foe) * (b.r[i] > 0.7 ? 1.3 : 1) * Math.sqrt(deep) - BOB * Math.sin(this.time.value * 5 + i) * deep;
    // (the drawn bank slopes out under the water: feet find it before they find the bed)
    const to = Math.max(low, h > surface + 0.01 ? h : low), step = RISES * this.dt, at = was === was ? Math.max(was - step * 1.6, Math.min(was + step, to)) : to;
    this.height[i] = at; this.wet[i] = at < surface - 0.12 ? Math.min(1, (surface - at) * 1.4) : 0;
    this.surface[i] = surface;
    return at;
  }

  /** How far (u) over the lower water the falling sheet stands at (x, y), below a fall: a body there is in it, not behind it. */
  private pour(w: World, x: number, y: number): number {
    const here = this.levelOf(w, cellAt(w, x, y));
    for (let r = 0.5; r < POUR; r += 0.5) {
      let up = 0;
      for (let k = 0; k < 8; k++) { const o = cellAt(w, x + r * Math.cos(k * Math.PI / 4), y + r * Math.sin(k * Math.PI / 4)); if (o >= 0 && w.terrain.depth[o]) up = Math.max(up, this.levelOf(w, o) - here); }
      if (up > 0.3) { const k = Math.min(1, Math.max(0, (r - 0.7) / (1.7 + 0.35 * up))); return up * (1 - k * k); }   // (as kit-fall.ts's lipOf: out over the lip, then down)
    }
    return 0;
  }

  /** The water's own height (u) in cell `c`: the floor's there, which knows no bank. */
  private levelOf(w: World, c: number): number {
    let h = this.levels.get(c);
    if (h === undefined) {
      const { gw } = w.dims, deep = w.terrain.depth, at = (o: number): number => this.level(((o % gw) + 0.5) * CELL - w.dims.w / 2, (Math.floor(o / gw) + 0.5) * CELL - w.dims.h / 2);
      h = at(c);
      // (right at the shore of water that doesn't run the scene may still answer with the bank's height: then it lies as the water a little further out does)
      if (deep[c] && !currentAt(sceneX(((c % gw) + 0.5) * CELL - w.dims.w / 2), sceneZ((Math.floor(c / gw) + 0.5) * CELL - w.dims.h / 2)) && [1, -1, gw, -gw].some((o) => !deep[c + o])) { let q = c; for (const o of [1, -1, gw, -gw, gw + 1, gw - 1, 1 - gw, -gw - 1]) if (deep[c + o * 3] > deep[q]) q = c + o * 3; h = Math.min(h, Math.max(at(q), h - BANK)); }
      this.levels.set(c, h);
    }
    return h;
  }

  /** The water's height at cell `c`, or by it: under a bridge the floor's own is the deck's. */
  private waterBy(w: World, c: number): number {
    const { gw, gh } = w.dims, i = c % gw, j = Math.floor(c / gw);
    for (let r = 0; r < 24; r++) for (const [u, v] of [[0, r], [0, -r], [r, 0], [-r, 0]]) if (i + u >= 0 && i + u < gw && j + v >= 0 && j + v < gh && w.terrain.water[(j + v) * gw + i + u]) return this.levelOf(w, (j + v) * gw + i + u);
    return this.levelOf(w, c);
  }

  /** After the bodies are placed. (cx, cy): the sim point in view. */
  sync(w: World, cx: number, cy: number, drawnAt: (i: number) => readonly [number, number]): void {
    const d = w.dims, m = new THREE.Matrix4(), s = w.surf;
    let n = 0;
    for (let i = 0; i < MAX_BODIES; i++) {
      if (!this.wet[i] || !alive(w, i)) continue;
      const [x, y] = drawnAt(i), size = (2.2 + w.bodies.r[i] * 2.6) * (0.45 + 0.55 * this.wet[i]);
      m.makeScale(size, 1, size).setPosition(sceneX(x), this.surface[i] + 0.035, sceneZ(y));
      this.rings.setMatrixAt(n, m); this.ringAt.setXY(n, this.wet[i], (i * 0.37) % 1); n++;
    }
    // (and where a piece of ice has just come loose)
    const r = w.rafts;
    if (r) for (let k = 0; k < r.lasts.length && n < MAX_BODIES; k++) {
      const c = r.lasts[k] && r.t[k] < T(0.9) ? cellAt(w, r.x[k], r.y[k]) : -1; if (c < 0 || !w.terrain.water[c] || this.wetAt(w, r.x[k], r.y[k] - r.reach[k] * 1.5) < 1 || this.wetAt(w, r.x[k], r.y[k] + r.reach[k] * 1.5) < 1) continue;
      const u = r.t[k] / T(0.9), size = r.reach[k] * (2.4 + 1.4 * u);
      m.makeScale(size, 1, size).setPosition(sceneX(r.x[k]), this.levelOf(w, c) + 0.03, sceneZ(r.y[k]));
      this.rings.setMatrixAt(n, m); this.ringAt.setXY(n, 1 - u, (k * 0.37) % 1); n++;
    }
    this.rings.count = n; this.rings.visible = n > 0;
    if (n) { this.rings.instanceMatrix.needsUpdate = true; this.ringAt.needsUpdate = true; }

    this.drawPieces(w, cx, cy);

    // the ice
    const x0 = Math.floor((cx + d.w / 2) / CELL) - SPAN / 2, y0 = Math.floor((cy + d.h / 2) / CELL) - SPAN / 2, near = (c: number): boolean => { const i = (c % d.gw) - x0, j = Math.floor(c / d.gw) - y0; return i > 0 && j > 0 && i < SPAN - 1 && j < SPAN - 1; };
    workAdd('water ice cells', w.live.n + this.stands.size);
    for (let k = 0; k < w.live.n; k++) { const c = w.live.cells[k]; if (s.kind[c] === SURF.floe && near(c) && !this.stands.has(c)) this.stands.set(c, 0); }
    if (!this.stands.size) { this.ice.visible = false; this.ice.count = 0; return; }
    this.px.fill(0); this.laid.fill(0);
    let count = 0;
    for (const [c, had] of this.stands) {
      const lies = s.kind[c] === SURF.floe, k = this.dt ? Math.max(0, Math.min(1, had + (lies ? 1 : -1) * (this.dt / FORMS))) : +lies; // (a still has no time for it to form in)
      if ((!lies && !k) || !near(c)) { this.stands.delete(c); continue; }
      this.stands.set(c, k);
      const i = (c % d.gw) - x0, j = Math.floor(c / d.gw) - y0, x = ((c % d.gw) + 0.5) * CELL - d.w / 2, y = (Math.floor(c / d.gw) + 0.5) * CELL - d.h / 2, q = (j * SPAN + i) * 4;
      this.px[q] = Math.round(255 * k); this.px[q + 1] = Math.round(255 * k * (lies ? Math.min(1, s.life[c] / T(FAILS)) : 0)); this.px[q + 2] = s.wear[c] > RAFT_WORN ? 0 : Math.round((k * 255 * s.wear[c]) / RAFT_WORN);
      // (and the cells round it, since its edge wanders out over them)
      const h = this.levelOf(w, c) + OVER;
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
        const at = (j + v) * SPAN + i + u;
        if (!this.laid[at]) { this.laid[at] = 1; this.ice.setMatrixAt(count++, m.identity().setPosition(sceneX(x + u * CELL), h, sceneZ(y + v * CELL))); }
      }
    }
    this.corner.value.set(sceneX(-d.w / 2), sceneZ(-d.h / 2));
    this.win.value.set(sceneX(x0 * CELL - d.w / 2), sceneZ(y0 * CELL - d.h / 2), SPAN * CELL, SPAN * CELL);
    this.ice.instanceMatrix.clearUpdateRanges(); this.ice.instanceMatrix.addUpdateRange(0, count * 16);
    this.tex.needsUpdate = true; this.ice.instanceMatrix.needsUpdate = true; this.ice.count = count; this.ice.visible = count > 0;
  }

  /** The pieces of river ice adrift, as slabs whose pattern goes with them. */
  private drawPieces(w: World, cx: number, cy: number): void {
    const r = w.rafts, geo = this.pieces.geometry, pos = geo.attributes.position.array as Float32Array, nor = geo.attributes.normal.array as Float32Array, ice = geo.attributes.aIce.array as Float32Array, wet = geo.attributes.aWet.array as Float32Array;
    const lapped = this.wash.geometry, wash = lapped.attributes.position.array as Float32Array, how = lapped.attributes.aWash.array as Float32Array;
    let v = 0, f = 0; const ox0 = sceneX(0), oz0 = sceneZ(0);
    const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, t: number, rim: number): void => { pos[v] = x; pos[v + 1] = y; pos[v + 2] = z; nor[v] = nx; nor[v + 1] = ny; nor[v + 2] = nz; ice[v] = u; ice[v + 1] = t; ice[v + 2] = rim; wet[v / 3] = this.wetAt(w, x - ox0, z - oz0); v += 3; };
    if (r) for (let k = 0; k < r.lasts.length; k++) {
      const c = r.lasts[k] ? cellAt(w, r.x[k], r.y[k]) : -1;
      if (c < 0 || Math.abs(r.x[k] - cx) > SPAN * CELL / 2 || Math.abs(r.y[k] - cy) > SPAN * CELL / 2) continue;
      this.afloat[k] = this.waterBy(w, c);
      // (it settles into the water as it comes loose, bobs, and sinks a little as it melts)
      const fresh = Math.min(1, r.t[k] / T(0.5)), left = raftLeft(r, k), top = this.afloat[k] + SLAB.over * (0.4 + 0.6 * left) - 0.1 * Math.sin(fresh * Math.PI) + 0.02 * Math.sin(this.time.value * 2.3 + k) + 0.012 * (k % 4), x = sceneX(r.x[k]), z = sceneZ(r.y[k]), own = k * 7.3;
      const turn = 2 * Math.PI * r.a[k], cos = Math.cos(turn), sin = Math.sin(turn), rim = this.outline(r, k, left), foam = this.afloat[k] + 0.025;
      for (let q = 0; q < SIDES; q++) {
        const at = (e: number): readonly [number, number] => { const a = (2 * Math.PI * (q + e)) / SIDES, d = rim[(q + e) % SIDES]; return [Math.cos(a) * d, Math.sin(a) * d]; };
        const [pu, pt] = at(0), [ou, ot] = at(1), px = (pu * cos - pt * sin) * left, pz = (pu * sin + pt * cos) * left, ox = (ou * cos - ot * sin) * left, oz = (ou * sin + ot * cos) * left;
        const l = Math.hypot(ox - px, oz - pz) || 1, nx = (oz - pz) / l, nz = (px - ox) / l, low = top - SLAB.over - SLAB.under;
        put(x, top, z, 0, 1, 0, own, own, 1); put(x + ox, top, z + oz, 0, 1, 0, ou + own, ot + own, 0); put(x + px, top, z + pz, 0, 1, 0, pu + own, pt + own, 0);
        put(x + px, top, z + pz, nx, 0, nz, pu + own, pt + own, -0.01); put(x + ox, top, z + oz, nx, 0, nz, ou + own, ot + own, -0.01); put(x + ox, low, z + oz, nx, 0, nz, ou + own, ot + own, -1);
        put(x + px, top, z + pz, nx, 0, nz, pu + own, pt + own, -0.01); put(x + ox, low, z + oz, nx, 0, nz, ou + own, ot + own, -1); put(x + px, low, z + pz, nx, 0, nz, pu + own, pt + own, -1);
        // (the water that washes round it)
        const pd = 1 + WASH / (Math.hypot(px, pz) || 1), od = 1 + WASH / (Math.hypot(ox, oz) || 1), lap = (a: number, b: number, t: number): void => { wash[f] = a; wash[f + 1] = foam; wash[f + 2] = b; how[f] = t; how[f + 1] = Math.min(1, (1 - r.t[k] / r.lasts[k]) * 4) * this.wetAt(w, a - ox0, b - oz0); how[f + 2] = own; f += 3; };
        lap(x + px, z + pz, 0); lap(x + ox * od, z + oz * od, 1); lap(x + px * pd, z + pz * pd, 1); lap(x + px, z + pz, 0); lap(x + ox, z + oz, 0); lap(x + ox * od, z + oz * od, 1);
      }
    }
    this.wash.visible = f > 0;
    this.pieces.visible = v > 0;
    if (!v) return;
    geo.setDrawRange(0, v / 3);
    for (const name of ['position', 'normal', 'aIce']) { const a = geo.attributes[name] as THREE.BufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, v); a.needsUpdate = true; }
    { const a = geo.attributes.aWet as THREE.BufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, v / 3); a.needsUpdate = true; }
    lapped.setDrawRange(0, f / 3);
    for (const name of ['position', 'aWash']) { const a = lapped.attributes[name] as THREE.BufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, f); a.needsUpdate = true; }
  }

  /** 1 over open water, 0 over anything else, and between the two across half a cell. */
  private wetAt(w: World, x: number, y: number): number {
    const { gw, gh } = w.dims, u = (x + w.dims.w / 2) / CELL - 0.5, v = (y + w.dims.h / 2) / CELL - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    const at = (p: number, q: number): number => (p >= 0 && q >= 0 && p < gw && q < gh && w.terrain.water[q * gw + p] ? 1 : 0);
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  }

  /** How far piece `k`'s edge lies from its middle, in SIDES directions, unturned and as large as when it broke off: its plate's shape with the corners knocked off, the rounder the more has melted, and chipped along the sides. */
  private outline(r: Rafts, k: number, left: number): Float64Array {
    const n = r.n[k], at = r.hull.length / r.n.length * k, raw = this.raw, out = this.rim;
    for (let q = 0; q < SIDES; q++) {
      const a = (2 * Math.PI * q) / SIDES, cx = Math.cos(a), cy = Math.sin(a);
      let far = r.reach[k];
      for (let e = 0; e < n; e++) {
        const i = at + e * 2, o = at + ((e + 1) % n) * 2, ex = r.hull[o] - r.hull[i], ey = r.hull[o + 1] - r.hull[i + 1], away = cx * ey - cy * ex;
        if (away > 1e-6) far = Math.min(far, Math.max(0.05, (r.hull[i] * ey - r.hull[i + 1] * ex) / away / RAFT_FINE));
      }
      raw[q] = far;
    }
    const even = 0.75 * (1 - left);
    for (let q = 0; q < SIDES; q++) {
      const near = (raw[(q + SIDES - 1) % SIDES] + 2 * raw[q] + raw[(q + 1) % SIDES]) / 4, wide = (raw[(q + SIDES - 3) % SIDES] + raw[(q + SIDES - 2) % SIDES] + raw[(q + 2) % SIDES] + raw[(q + 3) % SIDES] + 2 * near) / 6, a = (2 * Math.PI * q) / SIDES, chip = Math.sin(q * 127.1 + r.reach[k] * 311.7) * 43758.5453;
      out[q] = near + (wide - near) * (0.35 + even) + 0.06 * Math.sin(3 * a + k * 1.7) + 0.05 * Math.sin(8 * a + k * 2.9) + 0.09 * (chip - Math.floor(chip) - 0.5);
    }
    return out;
  }

  hide(): void { this.ice.visible = this.rings.visible = this.pieces.visible = this.wash.visible = false; this.stands.clear(); this.levels.clear(); this.height.fill(NaN); }
  dispose(): void { for (const m of [this.ice, this.rings, this.pieces, this.wash]) { this.scene.remove(m); m.geometry.dispose(); (m.material as THREE.Material).dispose(); if (m instanceof THREE.InstancedMesh) m.dispose(); } this.tex.dispose(); }
}

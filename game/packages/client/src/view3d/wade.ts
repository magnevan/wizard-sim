/**
 * Rivers and lakes one can wade (sim wade.ts), drawn: a body in the water sinks into it by how deep it stands there, with
 * rings running out round it, and the ice that Cold lays on it is a pale sheet with a thick edge that cracks as its time runs
 * out; on a river it cracks along its plates and goes to pieces that drift (sim rafts.ts). The ice is read from the floor's live cells, so a rollback needs nothing undone, and only the cells near the camera are drawn.
 */
import * as THREE from 'three';
import { CELL, KIND, MAX_BODIES, SURF, T, WADE, alive, cellAt, raftCorner, raftLeft, wadeAt, workAdd, type World } from '@wizard-sim/sim';
import { moodLit } from '../world/mood';
import { CRACKS } from './ice';
import { sceneX, sceneZ } from './scene-map';

/** u a wizard and a goblin sink where it is deepest; how much they bob; and how fast a body goes up or down in it, u/s (over a fall, up a bank). */
const SINK = { wizard: 1.15, foe: 0.75 }, BOB = 0.05, RISES = 6;
/** u in a frame that is no step but a blink. */
const JUMP = 1.5;
/** The farthest from a fall's lip, u, that its sheet meets the lower water. */
const POUR = 4.5;
/** The ice drawn: cells along a side of the square round the camera, u it lies over the water, and s it takes to form and to go. */
const SPAN = 144, OVER = 0.09, FORMS = 0.25;
/** Of the ice's time, the last s in which it cracks. */
const FAILS = 4;

/** The drifting pieces: u of ice over and under the water, and the most corners drawn. */
const SLAB = { over: 0.13, under: 0.3 }, CORNERS = 40 * 12;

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
float worn = smoothstep(.25, 1., wear), gap = plateEdge(vAt - uCorner + bend * .25);
ic = mix(ic, vec3(.01, .10, .20), (1. - smoothstep(.02 + .07 * worn, .05 + .10 * worn, gap)) * step(.01, worn) * (.5 + .5 * worn));`);
/** A drifting piece: `vRim` runs from 1 in its middle to 0 at its edge, and under 0 down its side. */
const PIECE = ICE_COLOUR('float icy = .42 + .5 * smoothstep(0., .30, vRim);', 'ic = mix(ic, mix(vec3(.05, .30, .62), vec3(.01, .09, .26), clamp(-vRim, 0., 1.)), step(vRim, -.001));');

export class WadeView {
  private readonly px = new Uint8Array(SPAN * SPAN * 4);
  private readonly laid = new Uint8Array(SPAN * SPAN);
  private readonly tex = new THREE.DataTexture(this.px, SPAN, SPAN, THREE.RGBAFormat);
  private readonly win = { value: new THREE.Vector4(0, 0, SPAN * CELL, SPAN * CELL) };
  private readonly ice: THREE.InstancedMesh;
  private readonly pieces: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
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
  /** The water's height at each drifting piece: under a bridge the floor's is the deck's. */
  private readonly afloat = new Float64Array(CORNERS / 12);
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
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aIce; varying vec2 vAt; varying float vRim;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = aIce.xy; vRim = aIce.z;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vRim;\n${ICE_HEAD}`).replace('#include <color_fragment>', `#include <color_fragment>\n${PIECE}`);
    };
    slab.customProgramCacheKey = () => 'wade-piece';
    moodLit(slab);
    // (per edge of a piece: its share of the top, and the side below it)
    for (const name of ['position', 'normal', 'aIce']) geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(CORNERS * 27), 3).setUsage(THREE.DynamicDrawUsage));
    this.pieces = new THREE.Mesh(geo, slab);
    this.pieces.receiveShadow = true;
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
    for (const m of [this.ice, this.rings, this.pieces]) { m.frustumCulled = false; scene.add(m); }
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
    if (h === undefined) this.levels.set(c, (h = this.level(((c % w.dims.gw) + 0.5) * CELL - w.dims.w / 2, (Math.floor(c / w.dims.gw) + 0.5) * CELL - w.dims.h / 2)));
    return h;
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
      const c = r.lasts[k] && r.t[k] < T(0.9) ? cellAt(w, r.x[k], r.y[k]) : -1; if (c < 0 || !w.terrain.water[c]) continue;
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
      const lies = s.kind[c] === SURF.floe, k = Math.max(0, Math.min(1, had + (lies ? 1 : -1) * (this.dt / FORMS)));
      if ((!lies && !k) || !near(c)) { this.stands.delete(c); continue; }
      this.stands.set(c, k);
      const i = (c % d.gw) - x0, j = Math.floor(c / d.gw) - y0, x = ((c % d.gw) + 0.5) * CELL - d.w / 2, y = (Math.floor(c / d.gw) + 0.5) * CELL - d.h / 2, q = (j * SPAN + i) * 4;
      this.px[q] = Math.round(255 * k); this.px[q + 1] = Math.round(255 * k * (lies ? Math.min(1, s.life[c] / T(FAILS)) : 0)); this.px[q + 2] = Math.round(k * Math.min(255, s.wear[c] / 235));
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
    const r = w.rafts, geo = this.pieces.geometry, pos = geo.attributes.position.array as Float32Array, nor = geo.attributes.normal.array as Float32Array, ice = geo.attributes.aIce.array as Float32Array;
    let v = 0;
    const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, t: number, rim: number): void => { pos[v] = x; pos[v + 1] = y; pos[v + 2] = z; nor[v] = nx; nor[v + 1] = ny; nor[v + 2] = nz; ice[v] = u; ice[v + 1] = t; ice[v + 2] = rim; v += 3; };
    if (r) for (let k = 0; k < r.lasts.length; k++) {
      const c = r.lasts[k] ? cellAt(w, r.x[k], r.y[k]) : -1;
      if (c < 0 || Math.abs(r.x[k] - cx) > SPAN * CELL / 2 || Math.abs(r.y[k] - cy) > SPAN * CELL / 2) continue;
      if (w.terrain.water[c]) this.afloat[k] = this.levelOf(w, c);
      // (it settles into the water as it comes loose, bobs, and sinks a little as it melts)
      const fresh = Math.min(1, r.t[k] / T(0.5)), left = raftLeft(r, k), top = this.afloat[k] + SLAB.over * (0.4 + 0.6 * left) - 0.1 * Math.sin(fresh * Math.PI) + 0.02 * Math.sin(this.time.value * 2.3 + k), x = sceneX(r.x[k]), z = sceneZ(r.y[k]), own = k * 7.3;
      const at = Array.from({ length: r.n[k] }, (_, q) => raftCorner(r, k, q));
      const turn = -2 * Math.PI * r.a[k], cos = Math.cos(turn), sin = Math.sin(turn), uv = ([a, b]: readonly [number, number]): [number, number] => [(a * cos - b * sin) / left + own, (a * sin + b * cos) / left + own];
      for (let q = 0; q < at.length; q++) {
        const p = at[q], o = at[(q + 1) % at.length], [pu, pt] = uv(p), [ou, ot] = uv(o), l = Math.hypot(o[0] - p[0], o[1] - p[1]) || 1, nx = (o[1] - p[1]) / l, nz = (p[0] - o[0]) / l, low = top - SLAB.over - SLAB.under;
        put(x, top, z, 0, 1, 0, own, own, 1); put(x + o[0], top, z + o[1], 0, 1, 0, ou, ot, 0); put(x + p[0], top, z + p[1], 0, 1, 0, pu, pt, 0);
        put(x + p[0], top, z + p[1], nx, 0, nz, pu, pt, -0.01); put(x + o[0], top, z + o[1], nx, 0, nz, ou, ot, -0.01); put(x + o[0], low, z + o[1], nx, 0, nz, ou, ot, -1);
        put(x + p[0], top, z + p[1], nx, 0, nz, pu, pt, -0.01); put(x + o[0], low, z + o[1], nx, 0, nz, ou, ot, -1); put(x + p[0], low, z + p[1], nx, 0, nz, pu, pt, -1);
      }
    }
    this.pieces.visible = v > 0;
    if (!v) return;
    geo.setDrawRange(0, v / 3);
    for (const name of ['position', 'normal', 'aIce']) { const a = geo.attributes[name] as THREE.BufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, v); a.needsUpdate = true; }
  }

  hide(): void { this.ice.visible = this.rings.visible = this.pieces.visible = false; this.stands.clear(); this.levels.clear(); this.height.fill(NaN); }
  dispose(): void { for (const m of [this.ice, this.rings, this.pieces]) { this.scene.remove(m); m.geometry.dispose(); (m.material as THREE.Material).dispose(); if (m !== this.pieces) (m as THREE.InstancedMesh).dispose(); } this.tex.dispose(); }
}

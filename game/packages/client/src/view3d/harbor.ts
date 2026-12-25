/**
 * The opening's harbor, drawn (sim harbor.ts): the frozen sheet over the bay with the kit's own water showing wherever it is
 * open, the sheet cracking and coming apart, the Cold source (snow-star.ts) between its two claws and the icehouse's doors, and what the store breathes out. All of it is read from w.ice, so a rollback needs nothing undone.
 * Nothing is drawn while nobody is near, and each frame touches only the cells that are lit or were a frame ago.
 * why: code/2026-12-23-the-bay-on-the-map, design/2026-12-24-the-harbor-thaws
 */
import * as THREE from 'three';
import { CELL, BAY, ICE, ICE_PHASE, IS, MAX_SEATS, SURF, T, byStore, doorsShut, gustFront, gustTell, harborPhase, iceSite, roadBreaks, workAdd, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { cloudify } from '../world/kit-ground';
import { hasKitModel, kitModel, yOf, type KitData } from '../world/kit-render';
import { haulRoad } from './haul-road';
import { motes } from './harbor-rock';
import { CRACKS, TRAIL_FRAG, WALL_FRAG, WIND_FRAG } from './ice';
import { sceneX, sceneZ, simX, simY } from './scene-map';
import { SnowStar } from './snow-star';

/** u from the source to the nearest wizard within which it is drawn. */
const NEAR = 130;
/** u the sheet lies over the water, and s it takes to come apart once it breaks. */
const OVER = 0.05, PARTS = 2.6;
/** The breath's height, u. */
const WALL_H = 3.4;
/** The source's size and glare after none, one, two and three casts of Fire: each shrinks and dims it, and it takes ICE.between to settle. */
const SWELL = [1.16, 1.02, 0.88, 0.74], GLARE = [1, 0.8, 0.6, 0.45];
/** Its middle over the floor, u; and the claws it hangs between: their size, and how far up the middle of one stands. */
const HANGS = 1.95, CLAWS = { size: 1.45, up: 1.37 } as const;
/** The fishing boat: how deep it sits, u, and how far it leans where the ice caught it, rad. */
const DRAUGHT = 0.12, CAUGHT = 0.1;

const SHEET = /* glsl */`
const vec3 OWN_LIGHT = vec3(.55), SUNLIT = vec3(.28, .42, .62);
uniform sampler2D uCells; uniform vec4 uBox; uniform float uOpen, uCrack, uApart; varying vec2 vSim;
${CRACKS}
vec3 cellsAt(vec2 p) { return texture2D(uCells, (p - uBox.xy) / uBox.zw).rgb; }
/** Your own ice at p, and any ice. */
vec2 iceAt(vec2 p) {
  vec3 c = cellsAt(p); float own = smoothstep(.28, .42, c.r);
  float old = uOpen > .5 ? step(uApart * 1.3 - .1, cracks(p * .42)) * step(uApart, .999) : 1.;
  return vec2(own, max(own, old * smoothstep(.42, .55, c.b) * (1. - smoothstep(.3, .45, c.g))));
}
/** The sheet's colour at p: nothing where the bay is open. */
vec3 sheetColour(vec2 p, out float rough) {
  vec2 q = p + (vec2(vnoise(p * 2.3), vnoise(p * 2.3 + 40.)) - .5) * .5;
  vec2 ice = iceAt(q);
  rough = .55;
  // its south edge has a thickness
  if (ice.y < .5) { if (iceAt(q - vec2(0., .3)).y < .5) discard; return vec3(.05, .20, .30); }
  float drift = vnoise(p * .13) * .6 + vnoise(p * .7) * .4;
  vec3 old = mix(vec3(.04, .16, .42), vec3(.16, .37, .76), smoothstep(.3, .75, drift));
  old = mix(old, vec3(.40, .66, 1.05), (1. - smoothstep(.0, .03, cracks(p * .14))) * .7);
  old = mix(old, vec3(.32, .56, .98), (1. - smoothstep(.0, .035, cracks(p * .43 + 7.))) * .3);
  vec3 col = mix(old, mix(vec3(.20, .46, .86), vec3(.38, .66, 1.05), vnoise(p * 1.7)), ice.x);
  float going = max(uCrack * (1. - ice.x), ice.x * (1. - smoothstep(.45, .98, cellsAt(q).r)));
  return mix(col, vec3(.03, .20, .27), (1. - smoothstep(going * .05, going * .13 + .001, cracks(p * mix(.42, 1.1, ice.x)))) * step(.02, going));
}`;

/** A shared effect's white, bluer: the opening's golden grade turns plain white to cream. */
const cold = (frag: string): string => frag.replace(/vec3\(\.93?, \.9[78], 1\.\)/g, 'vec3(.26, .55, 1.3)');
const PASS = 'varying vec2 vUv; varying vec3 vP; void main() { vUv = uv; vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }';
const ease = (k: number): number => { const e = Math.max(0, Math.min(1, k)); return e * e * (3 - 2 * e); };
const COLD = new THREE.Color(0x4cc4ff), EMBER = new THREE.Color(0xff7a2c);
type Ground = (x: number, y: number) => THREE.Vector3;

/** The thaw's drips, s after the rocks on the haul road begin to go: from when to when they are at their most, and the share that go on after. */
const DRIPS = [1.5, 4, 14, 22] as const, LAST = 0.35;
/** A drop's fall from `top` to the ground at 0, each on its own beat (motes). */
const FALL = 'float t = fract(uTime * (.75 + .5 * aSeed.y) + aSeed.x), top = TOP; p = vec3((aSeed.y - .5) * uSize.x, max(.05, top * (1. - t * t)), (fract(aSeed.z * 7.3) - .5) * uSize.z); s = vec2(.13, .2 + .6 * t); vA = min(1., t * 5.) * step(aSeed.z, uK);';
const DROP = 'gl_FragColor = vec4(.75, .9, 1., .8 * vA * smoothstep(1., .3, d));';

export class HarborView {
  /** Meltwater off the icehouse's eaves, and off the coping of the wall under the harbor stair, which falls from the courtyard's height to the quay's. */
  private eaves = motes(34, [16, 7, 0.5], FALL.replace('TOP', 'uSize.y'), DROP);
  private coping = motes(46, [0.5, 19, 38], FALL.replace('TOP', 'uSize.y * (.5 - (fract(aSeed.z * 7.3) - .5))'), DROP);
  private group = tag(new THREE.Group(), 'ground');
  private cells: THREE.DataTexture;
  private painted: number[] = [];
  /** The bay's box in floor cells: x and y of its first, and how many across and down. */
  private box: [number, number, number, number];
  private u = { uCells: { value: null as THREE.Texture | null }, uBox: { value: new THREE.Vector4() }, uOpen: { value: 0 }, uCrack: { value: 0 }, uApart: { value: 0 } };
  private breath = { uK: { value: 0 }, uTime: { value: 0 }, uR: { value: 0 } };
  private windU = { uK: { value: 0 }, uTime: { value: 0 } };
  private sheet: THREE.Mesh; private wind: THREE.Mesh; private wall: THREE.Mesh; private trail: THREE.Mesh;
  /** The source, where it hangs once the claws' model is there, and s to the store's next gust when it was last drawn. */
  private star = new SnowStar();
  private home: THREE.Vector3 | null = null;
  private due = 0;
  /** Its glow on the floor and over the doorstep: no light, which every lit surface of the map would pay for. */
  private glow = { uC: { value: new THREE.Color() }, uK: { value: 0 } };
  private pool: THREE.Mesh;
  private doors: THREE.Object3D[] = [];
  /** The kit it was placed on (when that was loaded). */
  private placed = -1;
  /** The fishing boat, and the height of the calm sea it lies in. */
  private boat: THREE.Object3D | null = null;
  private sea = 0;

  /** `sky`: the effects' scene, which the source is drawn in. */
  constructor(private parent: THREE.Object3D, private sky: THREE.Object3D, w: World) {
    this.sky.add(this.star.mesh);   // (there from the start, unseen, so that its shader is compiled behind the loading screen)
    const { gw, w: W, h: H } = w.dims, r = w.def.regions.find((g) => g.id === 'bay')!, o = iceSite(w), [ox, oy] = byStore(w, [0, 0]);
    const x0 = Math.round((r.x + W / 2) / CELL), y0 = Math.round((r.y + H / 2) / CELL), nx = Math.round(r.w / CELL), ny = Math.round(r.h / CELL), px = new Uint8Array(nx * ny * 4);
    this.box = [x0, y0, nx, ny];
    // (land beside the ice counts as sheet, 3 cells in: it stands over it, and the ice runs in under its edge)
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const c = (y0 + y) * gw + x0 + x;
      let ice = o.bay[c] === 1;
      if (!o.bay[c]) for (let dy = -3; dy <= 3 && !ice; dy++) for (let dx = -3; dx <= 3 && !ice; dx++) ice = o.bay[c + dy * gw + dx] === 1;
      px[(y * nx + x) * 4 + 2] = ice ? 255 : 0;
    }
    this.cells = new THREE.DataTexture(px, nx, ny, THREE.RGBAFormat);
    this.cells.magFilter = this.cells.minFilter = THREE.LinearFilter;
    this.cells.needsUpdate = true;
    this.u.uCells.value = this.cells;
    this.u.uBox.value.set(r.x, r.y, r.w, r.h);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.6, transparent: true, depthWrite: false }), shift = `vec2(${(-sceneX(0)).toFixed(3)}, ${(-sceneZ(0)).toFixed(3)})`;
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSim;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvSim = position.xz + ${shift};`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${SHEET}`)
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat bayRough; diffuseColor.rgb = sheetColour(vSim, bayRough);')
        // the golden sun would turn it to sand: it takes little of that, and has some light of its own
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * OWN_LIGHT; diffuseColor.rgb *= SUNLIT;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = bayRough;');
    };
    // (in 4 u squares: over one great quad, depth and place drift enough to let the water through)
    this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.h, Math.round(r.w / 4), Math.round(r.h / 4)).rotateX(-Math.PI / 2).translate(sceneX(r.x + r.w / 2), 0, sceneZ(r.y + r.h / 2)), mat);
    this.sheet.receiveShadow = true; this.sheet.renderOrder = -3;

    const [qx0, qy0, , qy1] = BAY.land[0], qx1 = BAY.lee[0];
    this.wind = new THREE.Mesh(new THREE.PlaneGeometry(qx1 - qx0, qy1 - qy0).rotateX(-Math.PI / 2).translate(sceneX(ox + (qx0 + qx1) / 2), 0, sceneZ(oy + (qy0 + qy1) / 2)), new THREE.ShaderMaterial({ uniforms: this.windU, transparent: true, depthWrite: false, fragmentShader: cold(WIND_FRAG).replace('smoothstep(0., .08, vUv.x)', 'smoothstep(1., .93, vUv.y) * smoothstep(0., .08, vUv.x)'), vertexShader: PASS }));
    this.wind.renderOrder = 4;
    this.wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, WALL_H, 96, 1, true).translate(0, WALL_H / 2, 0), new THREE.ShaderMaterial({ uniforms: this.breath, transparent: true, depthWrite: false, side: THREE.DoubleSide, fragmentShader: cold(WALL_FRAG), vertexShader: PASS }));
    this.trail = new THREE.Mesh(new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: this.breath, transparent: true, depthWrite: false, fragmentShader: cold(TRAIL_FRAG),
      vertexShader: 'varying vec2 vR; void main() { vec4 p = modelMatrix * vec4(position, 1.); vR = p.xz - modelMatrix[3].xz; gl_Position = projectionMatrix * viewMatrix * p; }',
    }));
    this.pool = new THREE.Mesh(new THREE.PlaneGeometry(13, 17).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: this.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: PASS,
      fragmentShader: 'varying vec2 vUv; uniform vec3 uC; uniform float uK; void main() { float d = length((vUv - vec2(.5)) * 2.); gl_FragColor = vec4(uC, uK * pow(max(0., 1. - d), 1.6)); }',
    }));
    this.pool.renderOrder = 3;
    for (const m of [this.wall, this.trail]) { m.frustumCulled = false; m.renderOrder = 5; }
    this.group.add(this.eaves.mesh, this.coping.mesh, this.sheet, this.pool, this.wind, this.wall, this.trail);
  }

  /** Everything at the height of the ground under it, once the kit is there to ask. */
  private place(w: World, ground: Ground, kit: THREE.Object3D): void {
    const at = (x: number, y: number): THREE.Vector3 => ground(...byStore(w, [x, y])).clone(), quay = at(0, 20), floor = at(3.4, 3), well = at(0, 0);
    const bay = at(-28, 30).y, p = new THREE.Vector3();
    this.sheet.position.y = bay + OVER;
    // the bay's water heaves higher than the sheet lies: it is drawn first and keeps no depth, and the sheet goes over it, under every effect
    kit.traverse((o) => {
      const m = o as THREE.Mesh, mat = m.material as THREE.Material | undefined;
      if (!m.isMesh || mat?.name !== 'water' || Math.abs(m.getWorldPosition(p).y - bay) > 0.5) return;
      m.renderOrder = -4; mat.depthWrite = false;
    });
    this.pool.position.set(well.x, floor.y + 0.12, well.z + 3);
    this.wind.position.y = quay.y + 0.5;
    this.eaves.mesh.position.copy(quay).setX(well.x).setZ(well.z + 2); this.coping.mesh.position.copy(quay).setX(well.x + 9.4).setZ(well.z + 26);
    for (const m of [this.wall, this.trail]) { m.position.copy(at(0, 2)); m.position.y = quay.y + 0.08; }
  }

  /** The pieces the map leaves to it (greybox.py harbor()): the source's two claws, and one leaf of the doors with its mirror; and the haul road's line. */
  private furnish(data: KitData, ground: Ground): void {
    if (!['cold-claw', 'icehouse-door', 'fishing-boat'].every(hasKitModel)) return;   // (asked again next frame)
    const by = (src: string): THREE.Object3D | null => {
      const it = data.instances.find((i) => i.src === src), o = it && kitModel(it.p.slice(it.p.indexOf('.') + 1));
      if (!it || !o) return null;
      const g = new THREE.Group();
      g.add(o); g.position.set(it.x, yOf(it.h), it.y);
      o.traverse((c) => { c.castShadow = c.receiveShadow = true; });
      return g;
    };
    const left = by('icehouse-claw-west'), right = by('icehouse-claw-east'), east = by('icehouse-leaf'), west = by('icehouse-leaf'), boat = by('fishing-boat');
    if (!left || !right || !east || !west || !boat) return;
    // (the model's middle is its origin, and its claw reaches west)
    for (const [claw, side] of [[left, -1], [right, 1]] as const) { claw.children[0].position.y = CLAWS.up; claw.children[0].scale.set(-side * CLAWS.size, CLAWS.size, CLAWS.size); cloudify(claw); }
    const middle = left.position.clone().lerp(right.position, 0.5);
    cloudify(east); cloudify(west); cloudify(boat);   // (they take the snow and its light as the walls do)
    west.children[0].scale.x *= -1; west.position.x = 2 * middle.x - east.position.x;
    east.userData.side = 1; west.userData.side = -1;
    this.doors = [east, west]; this.home = new THREE.Vector3(simX(middle.x), middle.y + HANGS, simY(middle.z));
    boat.rotation.y = 0.17; boat.rotation.order = 'YXZ'; this.boat = boat; this.sea = boat.position.y;
    this.group.add(left, right, east, west, boat);
    const line = data.instances.find((i) => i.src === 'haul-foot')?.pts;
    if (line) this.group.add(haulRoad(line, (x, z) => ground(simX(x), simY(z)).y));
  }

  sync(w: World, alpha: number, ground: Ground, kit: THREE.Object3D, loadedAt: number, data: KitData | undefined): void {
    const b = w.bodies, [ox, oy] = byStore(w, [0, 0]);
    let near = false;
    for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && Math.hypot(b.x[s] - ox, b.y[s] - oy) < NEAR) near = true;
    // (out of the scene while nobody is near, so no frame walks it)
    if (!near) { this.hide(); return; }
    if (!this.group.parent) this.parent.add(this.group);
    if (this.placed !== loadedAt) { this.place(w, ground, kit); this.placed = loadedAt; }
    if (!this.home && data) this.furnish(data, ground);
    const st = w.ice!.state, t = (w.clock[0] + alpha) / 60, p = harborPhase(w), since = (st[IS.since] + alpha) / 60;
    this.paint(w);
    this.breath.uTime.value = t;
    this.u.uOpen.value = st[IS.open];
    this.u.uCrack.value = p === ICE_PHASE.crack ? Math.min(1, 0.25 + since / ICE.cracks) : p === ICE_PHASE.swim ? 1 : 0;
    this.u.uApart.value = p === ICE_PHASE.swim ? Math.min(1, since / PARTS) : p >= ICE_PHASE.over ? 1 : 0;

    const wild = p === ICE_PHASE.quay, tell = wild && st[IS.woke] ? gustTell(w) : 0, front = gustFront(w), n = Math.min(ICE.casts, st[IS.heat]);
    // how far the source has settled since the last cast: only then can the next count
    const done = p === ICE_PHASE.still || p >= ICE_PHASE.crack ? 1 : wild ? (n ? 1 - Math.max(0, st[IS.warmT] - alpha) / T(ICE.between) : 1) : Math.min(1, since / ICE.between), left = n || !wild ? 1 - done : 0;
    const shut = doorsShut(w, alpha), to = wild ? n : ICE.casts, from = wild ? Math.max(0, n - 1) : n ? n - 1 : 0;
    const level = (of: readonly number[]): number => (p === ICE_PHASE.still ? of[ICE.casts] : of[from] + (of[to] - of[from]) * ease(done));
    const next = wild && st[IS.woke] ? st[IS.gust] / 60 : -1, ember = Math.min(1, 1.25 * left);
    if (this.home && shut < 1) {
      this.star.mesh.position.copy(this.home); this.star.mesh.position.x += Math.sin(t * 61) * 0.05 * left; this.star.mesh.scale.setScalar(level(SWELL));
      this.star.sync(next, next > this.due + 1 && this.due >= 0, ember, t);   // (its count starts over as a gust goes out)
    } else this.star.hide();
    this.due = next;
    this.glow.uC.value.copy(COLD).lerp(EMBER, ember); this.glow.uK.value = (0.16 + 0.3 * this.star.glow) * level(GLARE) + 0.3 * tell + 0.35 * left;
    for (const d of this.doors) d.rotation.y = d.userData.side * BAY.doors.ajar * Math.PI * 2 * (1 - shut);

    if (this.boat) {
      // held fast and leaning while the bay is ice, and rocking on the swell otherwise
      const free = p === ICE_PHASE.still ? 1 : ease(this.u.uApart.value);
      this.boat.position.y = this.sea - DRAUGHT + free * (0.22 * Math.sin(t * 1.3) + 0.1 * Math.sin(t * 2.3 + 1));
      this.boat.rotation.x = (1 - free) * CAUGHT + free * 0.1 * Math.sin(t * 1.1 + 2); this.boat.rotation.z = free * 0.05 * Math.sin(t * 1.6);
    }
    const melt = roadBreaks(w, alpha), wet = ease((melt - DRIPS[0]) / (DRIPS[1] - DRIPS[0])) * (1 - (1 - LAST) * ease((melt - DRIPS[2]) / (DRIPS[3] - DRIPS[2])));
    for (const d of [this.eaves, this.coping]) { d.mesh.visible = wet > 0; d.u.uK.value = wet; d.u.uTime.value = t; }
    // for a second before a gust the wind runs back into the store: seen from anywhere on the quay
    // (once the store is calm, until the doors have shut on it)
    const blows = wild ? 1 : p === ICE_PHASE.store ? 1 - shut : 0;
    this.wind.visible = blows > 0; this.windU.uK.value = blows * (0.55 - (0.25 * n) / ICE.casts + 0.4 * tell); this.windU.uTime.value = t - 3.2 * tell * ICE.tell;
    this.wall.visible = this.trail.visible = !!front || tell > 0;
    // before it comes, the doorway fills with white; then it goes out over the quay and the bay
    const far = front ? front[1] : 0, r = front ? Math.max(3, far) : 1.5 + 4 * tell, k = front ? Math.max(0, 1 - far / BAY.runs) : tell;
    this.wall.scale.set(r, front ? 1 : 0.5 + 0.5 * tell, r); this.trail.scale.set(r, 1, r);
    this.breath.uR.value = r; this.breath.uK.value = front ? 0.35 + 0.65 * k : 0.8 * tell;
  }

  /** What of the bay differs from the whole: your own ice, and holes. */
  private paint(w: World): void {
    const s = w.surf, { gw } = w.dims, px = this.cells.image.data as Uint8Array, [x0, y0, nx, ny] = this.box, bay = iceSite(w).bay;
    let changed = false;
    const put = (c: number): void => {
      const x = (c % gw) - x0, y = Math.floor(c / gw) - y0, q = (y * nx + x) * 4;
      if (x < 0 || y < 0 || x >= nx || y >= ny) return;
      const k = s.kind[c], r = k === SURF.floe ? 110 + Math.round(145 * Math.min(1, s.life[c] / T(ICE.fails))) : 0, g = k === SURF.hole ? 255 : 0;
      if (px[q] !== r || px[q + 1] !== g) { px[q] = r; px[q + 1] = g; changed = true; }
    };
    workAdd('bay drawn cells', this.painted.length + w.live.n);
    for (const c of this.painted) put(c);
    this.painted.length = 0;
    for (let k = 0; k < w.live.n; k++) { const c = w.live.cells[k]; if (bay[c]) { put(c); this.painted.push(c); } }
    if (changed) this.cells.needsUpdate = true;
  }

  hide(): void { this.group.removeFromParent(); this.star.hide(); this.due = -1; }
}

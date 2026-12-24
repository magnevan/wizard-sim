/**
 * The armillary's ring off its track, drawn (sim court-ring.ts). The kit's hanging-ring model stands on the armillary's own
 * middle: its `ring` hangs from the `bracket` with the low end in the broken `paving`, and the armillary's outermost ring,
 * which is the same one, is hidden meanwhile. Each blow of Earth swings it a little of the way home, where it sinks back some;
 * the third takes it all the way, along the turn the model itself carries (`home`, `homeTurn`). Violet sparks spill where it
 * grinds, and a few fly from whatever glances off it. While it hangs the ring the bracket holds on to stands still and the
 * others turn by fits. All of it is read from the world, so a rollback needs nothing undone.
 * why: design/2026-12-24-the-ring-off-its-track
 */
import * as THREE from 'three';
import { EL, LOOSE, RING_PHASE, RS, T, byRing, onRing, ringPhase, ringSergeant, ringWave, ringWorks, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { kitModel, looseSpin, yOf, type Inst, type KitData } from '../world/kit-render';
import type { BodyFx } from './fx/infusion';
import { motes } from './harbor-rock';
import { sceneX, sceneZ } from './scene-map';

/** u from the armillary to the nearest wizard within which it is drawn. */
const NEAR = 110;
/** The share of its way home the ring has come after each blow, and how much further the swing carries it before it sinks back to there. */
const HOLDS = [0, 0.1, 0.21] as const, OVER = 0.07;
/** s a blow's swing goes up, and how fast it settles after. */
const UP = 0.2, SETTLES = 3.2;
/** The sergeant's shove in her clip (s): it bites, she strains, and it has slipped back; and the share of the way it gives. */
const BITES = 0.72, STRAINS = 1.38, SLIPPED = 1.58, GIVES = 0.035;
/** The ring's no to whatever isn't Earth: how much it shivers, the share of its way; and the dull dust knocked off its low end, s and u along it. */
const NO = { shivers: 0.014, puff: 0.9, wide: 5.5 };
/** How far her walk carries her in one round of its clip, u. */
const STRIDE = 1.8;
/** Sparks where it grinds and off a blow, and s one of those lasts. */
const SPARKS = 60, CHIPS = 26, CHIP_S = 0.55;

/** The colour of what flies off, by the element that struck. */
const CHIP: Readonly<Record<number, number>> = { [EL.earth]: 0xa060ff, [EL.fire]: 0xff8a2a, [EL.water]: 0x5ab8ff, [EL.cold]: 0xa8e4ff, [EL.lightning]: 0xb0a0ff };
const clamp = (k: number): number => Math.max(0, Math.min(1, k));
const ease = (k: number): number => { const e = clamp(k); return e * e * (3 - 2 * e); };

/** s into her shove, by the clip's own time; undefined with none under way. The first sight's runs as the clip does; in those after it she holds the ring up a while before it slips. */
function shoving(w: World, alpha: number): number | undefined {
  const at = ringWorks(w, alpha), s = LOOSE.works;
  if (at !== undefined) {
    const [t0, t1, c0, c1] = at < s.bites ? [0, s.bites, 0, BITES] : at < s.holds ? [s.bites, s.holds, BITES, STRAINS] : at < s.slips ? [s.holds, s.slips, STRAINS, STRAINS] : at < s.slips + 0.2 ? [s.slips, s.slips + 0.2, STRAINS, SLIPPED] : [s.slips + 0.2, s.ends, SLIPPED, LOOSE.shoves];
    return c0 + (c1 - c0) * (at - t0) / (t1 - t0) - (c0 === c1 ? 0.04 * (1 - Math.cos((at - t0) * 23)) : 0); // (she trembles as she holds it)
  }
  const st = w.ring!.state, t = (st[RS.look] + alpha) / 60 - LOOSE.shove;
  return ringPhase(w) === RING_PHASE.hangs && st[RS.look] > 0 && t >= 0 && t < LOOSE.shoves ? t : undefined;
}
/** The sergeant's shove at the ring, as the body's own clip and its time (bodies.ts fx); null for anybody else, and while she walks or stands. */
export function ringBodyFx(w: World, i: number, alpha = 0): BodyFx | null {
  if (!w.ring || ringSergeant(w) !== i) return null;
  const t = shoving(w, alpha);
  const b = w.bodies, st = w.ring.state, [ax, ay] = ringPhase(w) === RING_PHASE.hangs ? onRing(w, ...LOOSE.her) : byRing(w, LOOSE.aside), now = (w.clock[0] + alpha) / 60, walks = t === undefined && st[RS.look] >= T(LOOSE.shove + LOOSE.shoves) && Math.hypot(b.x[i] - ax, b.y[i] - ay) > (ringPhase(w) === RING_PHASE.hangs ? LOOSE.beside : 0.2);
  // (her maul is out of the way: she wants both hands for this)
  return { lift: 0, lean: 0, away: [1, 0], flash: 0, props: [], ...(t !== undefined ? { move: 'shove', t } : walks ? { move: 'stride', t: (now * LOOSE.walks) / STRIDE } : { move: 'stand', t: now % 3.5 }) };
}

/** How far of its way home the ring is, 0 (hanging) to 1. */
export function ringHome(w: World, alpha = 0): number {
  const p = ringPhase(w), st = w.ring!.state;
  if (p === RING_PHASE.hush || p === RING_PHASE.mended || p === RING_PHASE.whole) return 1;
  const n = Math.min(st[RS.steps], HOLDS.length - 1), from = HOLDS[n];
  if (p === RING_PHASE.rises) {
    // it gathers way, and drops the last of it on to the track
    const u = clamp((st[RS.t] + alpha) / T(LOOSE.rises)), up = u < 0.86 ? 1.03 * ease(u / 0.86) : 1 + 0.03 * (1 - ease((u - 0.86) / 0.14));
    return from + (1 - from) * up;
  }
  const t = (st[RS.since] + alpha) / 60, was = n ? HOLDS[n - 1] : 0;
  const swung = !n ? 0 : t < UP ? was + (from + OVER - was) * ease(t / UP) : from + OVER * Math.exp(-(t - UP) * SETTLES) * Math.cos((t - UP) * 7);
  const s = shoving(w, alpha), gives = s === undefined ? 0 : GIVES * (s < STRAINS ? ease((s - BITES) / (STRAINS - BITES)) : 1 - ease((s - STRAINS) / (SLIPPED - STRAINS)));
  // (what isn't Earth only makes it shiver where it is)
  const no = (st[RS.glance] + alpha) / 60, shivers = no < 0.8 && no < t ? NO.shivers * Math.exp(-no * 5) * Math.sin(no * 75) : 0;
  return swung + gives + shivers + 0.0022 * Math.sin((w.clock[0] + alpha) * 0.9) * (1 + Math.sin((w.clock[0] + alpha) * 0.061)); // (it shudders where it grinds)
}

/** A streak lies the way its spark flies (`d`), thrown up and falling. */
const ALONG = 'r = (viewMatrix * vec4(d - vec3(0., 5. * t, 0.), 0.)).xy; r = length(r) > .01 ? normalize(r) : vec2(0., 1.);';
const SPARK_FRAG = 'float c = 1. - abs(vUv.x - .5) * 2.; float g = c * smoothstep(0., .6, vUv.y) * smoothstep(1., .9, vUv.y) * vA; gl_FragColor = vec4(mix(vec3(.45, .12, 1.), vec3(1.), c * c * vUv.y), g);';

/** The wave off the ring's landing: a crest over the paving with its shade behind it, `N` steps round, and how wide, u. */
const N = 120, WIDE = 5;
function crest(): { mesh: THREE.Mesh; at: THREE.BufferAttribute; k: THREE.IUniform<number> } {
  const g = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(new Float32Array((N + 1) * 6), 3), uv = new Float32Array((N + 1) * 4), index: number[] = [], k = { value: 0 };
  for (let n = 0; n <= N; n++) { uv.set([n / N, 0, n / N, 1], n * 4); if (n < N) index.push(n * 2, n * 2 + 2, n * 2 + 1, n * 2 + 1, n * 2 + 2, n * 2 + 3); }
  g.setAttribute('position', at); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(index);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { uK: k }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uK; varying vec2 vUv; void main() {
      float v = vUv.y + .05 * sin(vUv.x * 6.2832 * 23.) + .03 * sin(vUv.x * 6.2832 * 57.);
      float c = smoothstep(.55, .8, v) * smoothstep(1., .84, v), shade = smoothstep(0., .5, v) * smoothstep(.72, .5, v);
      vec3 col = mix(vec3(.3, .12, .28), mix(vec3(.72, .5, 1.), vec3(1.), c), c);
      gl_FragColor = vec4(col, uK * max(c, .5 * shade)); }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.visible = false;
  return { mesh, at, k };
}

export class CourtRingView {
  private group = tag(new THREE.Group(), 'ground');
  private piece: THREE.Group | null = null;
  private ring: THREE.Object3D | null = null;
  private bracket: THREE.Object3D | null = null;
  private hangs = { at: new THREE.Vector3(), turn: new THREE.Quaternion() };
  private home = { at: new THREE.Vector3(), turn: new THREE.Quaternion() };
  /** Sparks thrown out where it grinds: each on its own beat, another way each time. */
  private grind = motes(SPARKS, [1, 1, 1], `float n = uTime * (2.2 + 1.3 * aSeed.y) + aSeed.x, t = fract(n), k = fract(sin(floor(n) * 12.9 + aSeed.z * 78.2) * 437.6); float a = 6.2832 * fract(aSeed.z + k * 3.), up = .25 + 1.1 * k; vec3 d = vec3(cos(a), up, sin(a)) * (4. + 4.6 * aSeed.y); p = d * (1. - exp(-2.4 * t)) / 2.4 * 1.5 - vec3(0., 2.6 * t * t, 0.) + vec3(0., .25, 0.); ${ALONG} s = vec2(.17 + .12 * k, 2.1 * (1. - .7 * t)); vA = uK * (1. - t) * min(1., t * 14.) * step(k * .75, uK);`, SPARK_FRAG);
  /** The hard light at its foot, and the glow round it. */
  private glow = motes(3, [1, 1, 1], 'float f = .75 + .25 * sin(uTime * (31. + 17. * aSeed.x) + 9. * aSeed.y); p = vec3(0., .5, 0.); s = vec2((aSeed.z * 1.5 + 2.6) * f); vA = uK * f;', 'float c = pow(max(0., 1. - d), 5.); gl_FragColor = vec4(mix(vec3(.42, .1, 1.), vec3(1.), c), vA * (.4 * pow(max(0., 1. - d), 1.5) + c));');
  /** What flies off a blow, uTime 0 to 1 through it. */
  private chips = motes(CHIPS, [1, 1, 1], `float t = uTime, a = 6.2832 * aSeed.z; vec3 d = vec3(cos(a), .3 + 1.2 * aSeed.x, sin(a)) * (2. + 3. * aSeed.y); p = d * (1. - (1. - t) * (1. - t)) * .6 + vec3(0., 1. - 1.6 * t * t, 0.); ${ALONG} s = vec2(.16, 1.3 * (1. - .6 * t)); vA = uK * (1. - t);`, 'float c = 1. - abs(vUv.x - .5) * 2.; float g = c * smoothstep(0., .5, vUv.y) * vA; gl_FragColor = vec4(mix(uTint, vec3(1.), c * c * .8), g);');
  /** Dark dust knocked off its low end, with no light in it, where something other than Earth met it: it hangs and drops, uTime 0 to 1 through it. x runs along the ring. */
  private puff = motes(26, [1, 1, 1], `float x = aSeed.x - .5, a = 6.2832 * aSeed.z, o = sqrt(uTime); p = vec3(x * ${NO.wide.toFixed(1)} + cos(a) * .4 * o, 1. + x * x * 1.6 + (.5 + .9 * aSeed.y) * o - 1.3 * uTime * uTime, sin(a) * 1.1 * o); s = vec2(.5 + (.8 + .7 * aSeed.y) * o); vA = uK * min(1., uTime * 12.) * (1. - uTime);`, 'gl_FragColor = vec4(.17, .13, .13, .75 * vA * smoothstep(1., .3, d));');
  private wave = crest();
  /** The dust it kicks up, all along it: the scale carries it out, uTime 0 to 1 through its run. */
  private dust = motes(90, [1, 1, 1], 'float a = 6.2832 * aSeed.z; p = vec3(cos(a) * (1. - .09 * aSeed.x), 0., sin(a) * (1. - .09 * aSeed.x)); s = vec2(1.6 + 1.8 * aSeed.y); vA = uK * (.35 + .4 * aSeed.x);', 'gl_FragColor = vec4(.98, .84, .66, vA * smoothstep(1., .1, d));');
  /** When the dust last began to drop, s by the clock. */
  private dusts = -9;
  private placed: KitData | null = null;

  constructor(private parent: THREE.Object3D) { this.puff.mesh.renderOrder = 6; this.group.add(this.grind.mesh, this.glow.mesh, this.chips.mesh, this.puff.mesh, this.wave.mesh, this.dust.mesh); }

  /** The model on the armillary's middle, turned to where the ring leans out; nothing until it is there. */
  private place(data: KitData): void {
    this.piece?.removeFromParent(); this.piece = this.ring = this.bracket = null;
    const it: Inst | undefined = data.instances.find((i) => i.p === 'setpiece.armillary'), o = it && kitModel('hanging-ring');
    if (!it || !o) return;
    const at = (rot: number): number => Math.atan2(Math.cos(rot), Math.sin(rot)), way = LOOSE.way * Math.PI * 2, g = new THREE.Group();
    g.add(o); g.position.set(it.x, yOf(it.h), it.y); g.rotation.y = at(way); g.scale.setScalar(it.scale ?? 1);
    o.traverse((c) => { c.castShadow = c.receiveShadow = true; });
    this.ring = o.getObjectByName('ring') ?? null; this.bracket = o.getObjectByName('bracket') ?? null;
    if (this.ring) {
      this.hangs.at.copy(this.ring.position); this.hangs.turn.copy(this.ring.quaternion);
      this.home.at.fromArray(this.ring.userData.home as number[]);
      // (the model has the way home for a piece that faces as the armillary does)
      this.home.turn.fromArray(this.ring.userData.homeTurn as number[]).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), at(it.rot) - at(way)));
    }
    this.group.add(g); this.piece = g; this.placed = data;
  }

  sync(w: World, alpha: number, data: KitData | undefined, ground: (x: number, y: number) => THREE.Vector3): void {
    const b = w.bodies, [mx, my] = byRing(w, [0, 0]), p = ringPhase(w);
    looseSpin(p === RING_PHASE.whole || p === RING_PHASE.mended ? 'even' : p === RING_PHASE.hush ? 'still' : 'loose');
    let near = false;
    for (let s = 0; s < w.seats.active.length; s++) if (w.seats.active[s] && Math.hypot(b.x[s] - mx, b.y[s] - my) < NEAR) near = true;
    if (!near || !data || p === RING_PHASE.whole) { this.hide(); return; }
    if (this.placed !== data) this.place(data);
    if (!this.group.parent) this.parent.add(this.group);
    const st = w.ring!.state, t = (w.clock[0] + alpha) / 60, k = ringHome(w, alpha), home = p === RING_PHASE.hush || p === RING_PHASE.mended;
    if (this.ring) { this.ring.visible = !home; this.ring.position.lerpVectors(this.hangs.at, this.home.at, k); this.ring.quaternion.copy(this.hangs.turn).slerp(this.home.turn, k); }
    if (this.bracket) this.bracket.visible = !home;
    const [fx, fy] = onRing(w, 0, LOOSE.foot), foot = ground(fx, fy), since = (st[RS.since] + alpha) / 60;
    // more of them as it is shoved or struck
    const s = shoving(w, alpha), more = Math.max(s !== undefined && s > BITES && s < SLIPPED ? 1 : 0, st[RS.steps] && since < 0.6 ? 1 : 0);
    // (and they gutter for a moment at what isn't Earth)
    const no = (st[RS.glance] + alpha) / 60, gutters = no < since && no < NO.puff ? 1 - 0.8 * (1 - ease(no / NO.puff)) : 1;
    const spill = p === RING_PHASE.hangs ? (0.6 + 0.4 * more) * gutters : p === RING_PHASE.rises ? 1 - ease(since / 0.7) : 0;
    for (const m of [this.grind, this.glow]) { m.mesh.visible = spill > 0.01; m.mesh.position.set(sceneX(fx), foot.y, sceneZ(fy)); m.u.uK.value = spill; m.u.uTime.value = t; }
    this.roll(w, alpha, mx, my, ground);
    // off a blow: Earth's at the foot, anything else where it met it, in its own colour and fewer
    const off = (st[RS.glance] + alpha) / 60, own = st[RS.steps] > 0 && since < off, at = own ? since : off, [cx, cy] = own ? [fx, fy] : w.ring!.at;
    this.chips.mesh.visible = at < CHIP_S;
    if (at < CHIP_S) {
      this.chips.mesh.position.set(sceneX(cx), ground(cx, cy).y, sceneZ(cy)); this.chips.u.uTime.value = at / CHIP_S; this.chips.u.uK.value = own ? 1 : 0.7;
      this.chips.mesh.scale.setScalar(own ? 1.5 : 0.8);
      this.chips.u.uTint.value.set(CHIP[own ? EL.earth : st[RS.by]] ?? 0xffd890);
    }
    // (a beam held on it meets it again and again: the dust drops once, and then once more)
    if (t < this.dusts || (off < NO.puff && t - this.dusts >= NO.puff)) this.dusts = t - off;
    const drops = t - this.dusts;
    this.puff.mesh.visible = !own && drops < NO.puff;
    if (this.puff.mesh.visible) {
      const [x, y] = onRing(w, 0, LOOSE.row.out);
      this.puff.mesh.position.set(sceneX(x), ground(x, y).y, sceneZ(y)); this.puff.mesh.rotation.y = Math.PI / 2 - LOOSE.way * Math.PI * 2;
      this.puff.u.uTime.value = drops / NO.puff; this.puff.u.uK.value = 1;
    }
  }

  /** The wave, laid over whatever ground is under it. */
  private roll(w: World, alpha: number, mx: number, my: number, ground: (x: number, y: number) => THREE.Vector3): void {
    const r = ringWave(w, alpha), on = r !== undefined;
    this.wave.mesh.visible = this.dust.mesh.visible = on;
    if (r === undefined) return;
    const fades = Math.min(1, r / 5) * (1 - ease((r / LOOSE.wave.far - 0.55) / 0.45)), inner = Math.max(0, r - WIDE);
    for (let n = 0; n <= N; n++) {
      const a = (n / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      for (const [j, d] of [inner, r].entries()) { const p = ground(mx + c * d, my + s * d); this.wave.at.setXYZ(n * 2 + j, p.x, p.y + 0.2 + 0.35 * j, p.z); }
    }
    this.wave.at.needsUpdate = true; this.wave.k.value = fades;
    this.dust.mesh.position.set(sceneX(mx), ground(...onRing(w, 0, LOOSE.foot)).y + 0.5, sceneZ(my)); this.dust.mesh.scale.set(r, 1, r);
    this.dust.u.uK.value = fades;
  }

  hide(): void { this.group.removeFromParent(); }
}

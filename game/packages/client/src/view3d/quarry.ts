/**
 * The quarry's hammer, drawn (sim quarry.ts): its arm on the axle and the Earth source beside it
 * (earth-heart.ts): as that draws apart, what is loose round it goes light, the head too, and floats up; it slams shut and the weight comes back. The rise
 * is the warning, and it has to tell from anywhere on the floor, also where the head is above the picture: the head's shadow
 * gathers on the slab as it climbs, and grit runs off the beam. The blow is the Earth family's own impact (fx/earth-impact.ts)
 * with a light in the slab's cracks. When it falls, and how high it stands, is the sim's to say, so nothing here is kept between
 * frames and a rollback needs nothing undone. Nothing is in the scene while nobody is near.
 * why: design/2026-12-24-the-quarrys-hammer
 */
import * as THREE from 'three';
import { MAX_SEATS, QS, QUARRY, T, beating, hammerLift, hammerStopped, liftAt, markerOf, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { kitModel, yOf, type Inst, type KitData } from '../world/kit-render';
import { GroundDecal } from './fx/decal';
import type { EarthImpacts } from './fx/earth-impact';
import { EARTH_TEX } from './fx/earth-sheets';
import { EarthHeart } from './earth-heart';
import { motes } from './harbor-rock';

/** u from the slab to the nearest wizard within which it is drawn. */
const NEAR = 60;
/** How far the arm turns up from the blow, rad. */
const UP = (40 * Math.PI) / 180;
/** The head's foot, u from the slab's middle and over it, down and up: where the grit falls from. */
const HEAD = [-0.3, 1.2] as const, HEAD_UP = [-1.7, 5.2] as const;
/** Quiet, how far the source hangs open, and how bright it is inside. */
const CALM = 0.24, EMBER = 0.4;

const ease = (k: number): number => { const e = Math.max(0, Math.min(1, k)); return e * e * (3 - 2 * e); };

/** On the slab: the head's shadow, and the light in the cracks after a blow. uS: x, z, the slab's radius, the shadow's strength; uG: the light's strength, how far it has run, the star's turn. */
const LOOK = /* glsl */ `
uniform vec4 uS; uniform vec3 uG; uniform sampler2D uCracks; uniform float uHasCracks;
vec4 decal(vec3 wp) {
  vec2 d = (wp.xz - uS.xy) / uS.z; float r = length(d);
  // it gathers: wide and faint as the head leaves, smaller and dark when it hangs over the slab
  float rim = mix(1.05, 0.8, uS.w), s = (1.0 - smoothstep(rim - 0.4, rim, r)) * uS.w * 0.46;
  float cs = cos(uG.z), sn = sin(uG.z); vec2 q = vec2(cs * d.x - sn * d.y, sn * d.x + cs * d.y) / 1.25;
  float c = 0.0;
  if (uHasCracks > 0.5 && length(q) < 1.0) { vec2 u = q * 0.5 + 0.5; c = texture(uCracks, u * 0.5).r; }
  float run = smoothstep(0.02, 0.0, r - uG.y * 1.2), g = (smoothstep(0.2, 0.75, c) + 0.35 * (1.0 - smoothstep(0.0, 0.9, r))) * run * uG.x;
  return vec4(vec3(1.0, 0.5, 0.1) * g * 2.1, s * (1.0 - g));
}`;

/** Dust driven out over the floor, uSize.x u far; it thins where a puff meets the floor (vUp: u over it), or the floor would cut it off along a line. */
const dust = (n: number, size: readonly [number, number, number]): ReturnType<typeof motes> => motes(n, size, 'float a = (aSeed.x + .02 * aSeed.z) * 6.2832, go = 1. - exp(-uTime * (3.4 + 1.2 * aSeed.y)); p = vec3(cos(a) * uSize.x * go * (.82 + .18 * aSeed.z), .25 + uSize.y * aSeed.y * go * (1. - .4 * go), sin(a) * uSize.x * go * (.82 + .18 * aSeed.z)); s = vec2((1. + 1.5 * aSeed.z) * (.5 + go)); vA = uK * smoothstep(0., .06, uTime) * (1. - smoothstep(.35, 1.25, uTime + .3 * aSeed.y));',
    'gl_FragColor = vec4(mix(vec3(.62, .44, .25), vec3(.86, .7, .47), vUv.y), .42 * vA * smoothstep(1., .05, d) * smoothstep(0., .8, vUp));');

export class QuarryView {
  private group = tag(new THREE.Group(), 'ground');
  private arm: THREE.Object3D | null = null;
  private heart = new EarthHeart();
  private placed: KitData | null = null;
  private slab: GroundDecal;
  /** The source's shadow, and its light in the ground under it. */
  private under: GroundDecal;
  /** The floor under the source, in the effects' scene. */
  private foot = new THREE.Vector3();
  /** Grit off the head and the beam as it climbs; and what rises round the source as things go light. */
  private grit = motes(34, [3.4, 5.4, 1.6], 'float t = fract(uTime * (.75 + .5 * aSeed.y) + aSeed.x); p = vec3((aSeed.y - .5) * uSize.x, -uSize.y * t * t, (aSeed.z - .5) * uSize.z); s = mix(vec2(.1, .16), vec2(.75), step(.72, aSeed.z)) * (1. + t); vA = uK * min(1., t * 6.) * (1. - t) * mix(.95, .4, step(.72, aSeed.z));',
    'gl_FragColor = vec4(.55, .4, .24, vA * smoothstep(1., .2, d));');
  private gather = motes(26, [3.3, 2.6, 3.3], 'float t = fract(uTime * (.5 + .3 * aSeed.y) + aSeed.x), a = aSeed.z * 6.2832; p = vec3(cos(a) * uSize.x * (1. - .5 * t), .3 + uSize.y * t, sin(a) * uSize.z * (1. - .5 * t)); s = vec2(.12 + .16 * aSeed.y); vA = uK * min(1., t * 5.) * (1. - t);',
    'gl_FragColor = vec4(1., .72, .3, vA * smoothstep(1., .1, d));');

  /** The dust the blow drives out over the floor, as far as it throws people: uTime s since it fell. */
  private wave = dust(110, [QUARRY.ring, 1.5, 1]);
  /** And what the source shakes off as it slams shut. */
  private puff = dust(60, [3.4, 1.1, 1]);

  /** `sky`: the effects' scene, which counts in sim u; `impacts`: the Earth spells' own, which draw the blow. */
  constructor(private parent: THREE.Object3D, private sky: THREE.Object3D, private impacts: EarthImpacts, private ground: (x: number, y: number) => THREE.Vector3) {
    const decal = (): GroundDecal => new GroundDecal({ look: LOOK, step: 1, lift: 0.14, order: -1, uniforms: { uS: { value: new THREE.Vector4() }, uG: { value: new THREE.Vector3() }, uCracks: { value: EARTH_TEX.cracks }, uHasCracks: { value: EARTH_TEX.cracks ? 1 : 0 } } }, (x, z) => ground(x, z).y);
    this.slab = decal(); this.under = decal(); this.under.mesh.name = 'quarry.under';
    this.slab.mesh.name = 'quarry.slab';
    this.group.add(this.grit.mesh, this.gather.mesh, this.wave.mesh, this.puff.mesh);
  }

  /** The piece the map leaves to it, once its model is there. */
  private place(data: KitData, w: World): void {
    const by = (src: string): Inst | undefined => data.instances.find((i) => i.src === src);
    const put = (it: Inst | undefined): THREE.Object3D | null => {
      const o = it && kitModel(it.p.slice(it.p.indexOf('.') + 1));
      if (!it || !o) return null;
      const g = new THREE.Group();
      g.add(o); g.position.set(it.x, yOf(it.h), it.y); g.rotation.y = Math.atan2(Math.cos(it.rot), Math.sin(it.rot)); g.scale.setScalar(it.scale ?? 1);
      o.traverse((c) => { c.castShadow = c.receiveShadow = true; });
      return g;
    };
    const hammer = put(by('quarry-hammer')), at = markerOf(w.def, 'earth-well')!;
    if (!hammer) return;   // (asked again next frame)
    this.arm = hammer.getObjectByName('arm') ?? null; hammer.getObjectByName('cog')?.removeFromParent();   // (the source needs no wheel: it takes the weight off the head)
    const foot = this.ground(at.x, at.y);
    this.gather.mesh.position.copy(foot); this.puff.mesh.position.copy(foot); this.foot.set(at.x, foot.y, at.y);
    const slab = markerOf(w.def, 'anvil')!;
    this.group.add(hammer);
    this.under.cover({ x0: at.x - 3, z0: at.y - 3, x1: at.x + 3, z1: at.y + 3 });
    this.slab.cover({ x0: slab.x - 3, z0: slab.y - 3, x1: slab.x + 3, z1: slab.y + 3 });
    this.placed = data;
  }

  sync(w: World, alpha: number, data: KitData | undefined, sceneAt: (x: number, y: number) => THREE.Vector3): void {
    const b = w.bodies, at = markerOf(w.def, 'anvil');
    let near = false;
    if (at) for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && Math.hypot(b.x[s] - at.x, b.y[s] - at.y) < NEAR) near = true;
    if (!near || !data || !at) { this.hide(); return; }
    if (this.placed !== data) this.place(data, w);
    if (!this.placed) return;
    if (!this.group.parent) { this.parent.add(this.group); this.sky.add(this.slab.mesh, this.under.mesh, this.heart.group); }
    const st = w.quarry!.state, t = (w.clock[0] + alpha) / 60, lift = hammerLift(w, alpha), wild = beating(w), stopped = hammerStopped(w), beat = st[QS.beat] + (wild ? alpha : 0);
    const top = T(QUARRY.beat - QUARRY.falls), climbs = stopped ? lift : liftAt(Math.min(beat, top)), climbing = wild && beat > T(QUARRY.beat - QUARRY.falls - QUARRY.rises) && beat < top;
    if (this.arm) this.arm.rotation.z = UP * lift;
    // the source: it draws apart as the head climbs and slams shut as that falls, strains and rattles under hands that hold it, and is quiet once mended
    const hold = Math.min(1, (st[QS.hold] + (st[QS.hold] ? alpha : 0)) / T(QUARRY.hold)), mend = stopped ? (st[QS.mend] + alpha) / 60 : 0, calm = ease((mend - QUARRY.earth) / 2.2);
    const open = lift + (CALM + 0.1 * Math.sin(t * 0.9) - lift) * calm, since = st[QS.blows] > 0 ? beat / 60 + mend : 9;   // (the beat stands still once it is stopped)
    const glow = stopped ? open + (EMBER + 0.08 * Math.sin(t * 1.6) - open) * calm : climbs + (0.07 + 0.1 * hold) * Math.sin(t * 13) + 0.7 * hold;
    this.heart.sync(this.foot, t, open, wild && beat >= top ? 1 : open, since, Math.max(0, glow), wild ? 0.018 + 0.2 * hold * (1 - hold) : 0);
    (this.under.u.uS.value as THREE.Vector4).set(this.foot.x, this.foot.z, 2.4, 0.95 - 0.3 * open);
    (this.under.u.uG.value as THREE.Vector3).set(0.12 + 0.5 * Math.max(0, glow), 1, 0.4);
    this.gather.mesh.visible = true; this.gather.u.uK.value = 0.6 * Math.max(open, hold) + 0.4 * hold; this.gather.u.uTime.value = t;
    // grit off the beam while it climbs
    const head = sceneAt(at.x, at.y), g = this.grit;
    g.mesh.visible = climbing; g.u.uK.value = Math.min(1, 4 * climbs * (1.15 - climbs) + 0.25); g.u.uTime.value = t;
    g.mesh.position.set(head.x + HEAD[0] + (HEAD_UP[0] - HEAD[0]) * lift, head.y + HEAD[1] + (HEAD_UP[1] - HEAD[1]) * lift, head.z);
    // the shadow under it, and the light in the cracks as it lands
    const fresh = Math.max(0, 1 - since / 0.75);
    (this.slab.u.uS.value as THREE.Vector4).set(at.x, at.y, QUARRY.slab, stopped ? 0.35 * lift : ease(climbs));
    (this.slab.u.uG.value as THREE.Vector3).set(fresh * fresh, Math.min(1, since / 0.08), (st[QS.blows] % 7) * 0.9);
    for (const d of [this.wave, this.puff]) { d.mesh.visible = since < 1.4; d.u.uK.value = d === this.wave ? 1 : 0.6; d.u.uTime.value = since; }
    this.wave.mesh.position.copy(head);
    if (wild && st[QS.blows] && beat < T(1)) {
      const y = head.y + 0.4;
      this.impacts.add({ t: (w.clock[0] - st[QS.beat]) / 60, x: at.x, z: at.y, y, ux: 0, uz: 0, n: 3, r: 0.42, seed: 40 + st[QS.blows] * 17, key: `quarry:${w.clock[0] - st[QS.beat]}` });
    }
  }

  hide(): void { this.group.removeFromParent(); for (const o of [this.slab.mesh, this.under.mesh, this.heart.group]) o.removeFromParent(); }
}

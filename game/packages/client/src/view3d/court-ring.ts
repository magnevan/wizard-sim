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
import { EL, LOOSE, RING_PHASE, RS, T, byRing, onRing, ringPhase, ringSergeant, type World } from '@wizard-sim/sim';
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
/** Sparks where it grinds and off a blow, and s one of those lasts. */
const SPARKS = 60, CHIPS = 26, CHIP_S = 0.55;

/** The colour of what flies off, by the element that struck. */
const CHIP: Readonly<Record<number, number>> = { [EL.earth]: 0xa060ff, [EL.fire]: 0xff8a2a, [EL.water]: 0x5ab8ff, [EL.cold]: 0xa8e4ff, [EL.lightning]: 0xb0a0ff };
const clamp = (k: number): number => Math.max(0, Math.min(1, k));
const ease = (k: number): number => { const e = clamp(k); return e * e * (3 - 2 * e); };

/** s into her shove, by the clip's own time; undefined with none under way. */
function shoving(w: World, alpha: number): number | undefined {
  const st = w.ring!.state, t = (st[RS.look] + alpha) / 60 - LOOSE.shove;
  return st[RS.look] > 0 && t >= 0 && t < LOOSE.shoves ? t : undefined;
}
/** The sergeant's shove at the ring, as the body's own clip and its time (bodies.ts fx); null for anybody else, and while she walks or stands. */
export function ringBodyFx(w: World, i: number, alpha = 0): BodyFx | null {
  if (!w.ring || ringSergeant(w) !== i) return null;
  const t = shoving(w, alpha);
  if (t !== undefined) return { lift: 0, lean: 0, away: [1, 0], flash: 0, move: 'shove', t };
  return { lift: 0, lean: 0, away: [1, 0], flash: 0, move: 'idle', t: (w.clock[0] / 60) % 3.5, walk: 'whole' };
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
  return swung + gives + 0.0022 * Math.sin((w.clock[0] + alpha) * 0.9) * (1 + Math.sin((w.clock[0] + alpha) * 0.061)); // (it shudders where it grinds)
}

/** A streak lies the way its spark flies (`d`), thrown up and falling. */
const ALONG = 'r = (viewMatrix * vec4(d - vec3(0., 5. * t, 0.), 0.)).xy; r = length(r) > .01 ? normalize(r) : vec2(0., 1.);';
const SPARK_FRAG = 'float c = 1. - abs(vUv.x - .5) * 2.; float g = c * smoothstep(0., .6, vUv.y) * smoothstep(1., .9, vUv.y) * vA; gl_FragColor = vec4(mix(vec3(.45, .12, 1.), vec3(1.), c * c * vUv.y), g);';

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
  private placed: KitData | null = null;

  constructor(private parent: THREE.Object3D) { this.group.add(this.grind.mesh, this.glow.mesh, this.chips.mesh); }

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
    const spill = p === RING_PHASE.hangs ? 0.6 + 0.4 * more : p === RING_PHASE.rises ? 1 - ease(since / 0.7) : 0;
    for (const m of [this.grind, this.glow]) { m.mesh.visible = spill > 0.01; m.mesh.position.set(sceneX(fx), foot.y, sceneZ(fy)); m.u.uK.value = spill; m.u.uTime.value = t; }
    // off a blow: Earth's at the foot, anything else where it met it, in its own colour and fewer
    const off = (st[RS.glance] + alpha) / 60, own = st[RS.steps] > 0 && since < off, at = own ? since : off, [cx, cy] = own ? [fx, fy] : w.ring!.at;
    this.chips.mesh.visible = at < CHIP_S;
    if (at < CHIP_S) {
      this.chips.mesh.position.set(sceneX(cx), ground(cx, cy).y, sceneZ(cy)); this.chips.u.uTime.value = at / CHIP_S; this.chips.u.uK.value = own ? 1 : 0.7;
      this.chips.mesh.scale.setScalar(own ? 1.5 : 0.6);
      this.chips.u.uTint.value.set(CHIP[own ? EL.earth : st[RS.by]] ?? 0xffd890);
    }
  }

  hide(): void { this.group.removeFromParent(); }
}

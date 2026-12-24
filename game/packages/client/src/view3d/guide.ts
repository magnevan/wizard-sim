/**
 * The people you follow (sim guide.ts), drawn from w.guide alone, so a late joiner and a rollback see them right:
 * their bodies' standing poses (the young guard waves while he waits), an arrow on the ground for a wizard who has run
 * ahead of the guard, and the view's small lean towards them while they wait for you.
 */
import * as THREE from 'three';
import { clearWay, flameOn, newsBody, LEAD_GUARD, LEADERS, LEAD_PHASE, leadAlong, leadBody, leadFlinch, leadPhase, leadRoutes, leadWaiting, leaderOf, routeAt, routePoint, MAX_SEATS, KIND, PATIENTS, WEST_LEAD, leadWho, type LeadRoute, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { inHand } from './bout';
import type { BodyFx } from './fx/infusion';
import { gardenGlance } from './garden';

/** s of standing before the guard waves (longer than he waits for somebody who is coming), s a wave takes and s between waves. */
const WAVE_AFTER = 1.6, WAVE = 2.2, EVERY = 4;
/**
 * The stretch of each clip that keeps facing ahead, and s there and back: the whole of `idle`, and of the `wave` made on it,
 * looks round behind, which undoes their turning to you. The wave's is one swing of the hand.
 */
export const STAND = { from: 3.4, to: 4, s: 2.6 };
const WAVES = { from: 0.39, to: 0.67, s: 0.62 }, NURSE = { from: 0, to: 0.75, s: 3 };
export const sway = (c: { from: number; to: number; s: number }, t: number): number => c.from + (c.to - c.from) * (0.5 - 0.5 * Math.cos((t / c.s) * Math.PI * 2));
/** u along the route a wizard is past a leader before the arrow shows, and how far on it points. */
const AHEAD = 6, POINT = 8;
/** u back along the route that the arrow looks for a place it can point straight at, and u between the places it tries. */
const BACK = 40, TRY = 2;
/** The most (u) the view leans towards a waiting guard, the share of the way it goes, and how far off one is still leaned to. */
const LEAN = 3, LEAN_SHARE = 0.35, LEAN_REACH = 22;

/** A leader's pose as they stand (walking and running are the body's own); null for anybody else. */
export function guideBodyFx(w: World, i: number, alpha = 0): BodyFx | null {
  if (i === newsBody(w)) return { lift: 0, lean: 0, away: [1, 0], flash: 0, props: [], move: 'idle', t: sway(STAND, (w.clock[0] + alpha) / 60), walk: 'whole' };
  const n = leaderOf(w, i);
  if (n < 0) return null;
  const now = (w.clock[0] + alpha) / 60;
  const pose: BodyFx = { lift: 0, lean: 0, away: [1, 0], flash: 0, props: [] };
  if (n === LEAD_GUARD) pose.glance = gardenGlance(w, i, alpha);
  if (n === WEST_LEAD) { const who = PATIENTS[leadWho(w)]; pose.props = who && inHand(who); }
  if (n !== LEAD_GUARD) return { ...pose, move: 'look', t: sway(NURSE, now), walk: 'whole' };
  if (leadFlinch(w, n) > 0) return { ...pose, move: 'scared', t: 0.5 + now % 1.5, walk: 'whole' };
  const waited = leadWaiting(w, n) / 60 - WAVE_AFTER, turn = waited % EVERY;
  return waited >= 0 && turn < WAVE ? { ...pose, move: 'wave', t: sway(WAVES, turn), walk: 'whole' } : { ...pose, move: 'idle', t: sway(STAND, now), walk: 'whole' };
}

/** A chevron lying on the ground, pointing along +x. */
function chevron(): THREE.BufferGeometry {
  const s = new THREE.Shape([new THREE.Vector2(0.55, 0), new THREE.Vector2(-0.15, 0.6), new THREE.Vector2(-0.5, 0.6), new THREE.Vector2(0.2, 0), new THREE.Vector2(-0.5, -0.6), new THREE.Vector2(-0.15, -0.6)]);
  return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
}

/** u: this far from the way west, somebody has gone on past its end. */
const OFF = 25;

/**
 * Where an arrow for a wizard at (x, y), `mine` u along the route, points: the furthest place on the route, up to POINT on, with
 * nothing in between. Off the road behind a fence that is where they left it, further back. Undefined when there is none.
 */
export function arrowTo(w: World, r: LeadRoute, x: number, y: number, mine: number): [number, number] | undefined {
  for (let s = mine + POINT; s >= Math.max(0, mine - BACK); s -= TRY) {
    const p = routePoint(r, s);
    if (Math.hypot(p[0] - x, p[1] - y) > TRY && clearWay(w, x, y, p[0], p[1])) return p;
  }
  return undefined;
}

export class GuideView {
  private group = new THREE.Group();
  private arrows: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[][] = [];
  private lean = { x: 0, y: 0 };

  constructor(private parent: THREE.Object3D) {
    tag(this.group, 'effects');
    const geo = chevron();
    for (let s = 0; s < MAX_SEATS; s++) {
      this.arrows.push([0, 1, 2].map(() => {
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, depthWrite: false, depthTest: false }));
        m.renderOrder = 5;
        return m;
      }));
    }
  }

  hide(): void { this.group.removeFromParent(); this.lean.x = this.lean.y = 0; }

  /** The arrows of this screen's wizards. `ground` turns a sim point into the scene position of the ground there. */
  sync(w: World, now: number, local: (seat: number) => boolean, at: (i: number) => readonly [number, number], ground: (x: number, y: number) => THREE.Vector3): void {
    if (!this.group.parent) this.parent.add(this.group);
    const routes = leadRoutes(w.def);
    for (let s = 0; s < MAX_SEATS; s++) {
      let to: [number, number] | undefined, x = 0, y = 0;
      for (let n = 0; n < LEADERS.length; n++) {
        const r = routes[n], phase = leadPhase(w, n);
        if (!r || !w.seats.active[s] || w.bodies.kind[s] !== KIND.wizard || !local(s) || (phase !== LEAD_PHASE.lead && phase !== LEAD_PHASE.back)) continue;
        if (n === WEST_LEAD && flameOn(w)) continue; // the shield fight has begun: nobody leads there
        [x, y] = at(s);
        const mine = routeAt(r, x, y);
        // well past where the way west ends there is nothing to be sent back to
        if (n === WEST_LEAD) { const [px, py] = routePoint(r, mine); if (Math.hypot(x - px, y - py) > OFF) continue; }
        if (mine > leadAlong(w, n) + AHEAD && mine < r.s[r.s.length - 1] - 2) to = arrowTo(w, r, x, y, mine);
      }
      this.arrows[s].forEach((m, k) => {
        // in the scene only while it shows, so idle arrows cost the frame nothing
        const dx = to ? to[0] - x : 0, dy = to ? to[1] - y : 0, d = Math.hypot(dx, dy) || 1, u = 1.8 + k * 0.9;
        if (!to || u > d) { m.removeFromParent(); return; }   // (none past the place it points at)
        if (!m.parent) this.group.add(m);
        m.position.copy(ground(x + (dx / d) * u, y + (dy / d) * u));
        m.position.y += 0.12;
        m.rotation.y = -Math.atan2(dy, dx);
        m.material.opacity = 0.45 + 0.45 * Math.max(0, Math.sin(now / 160 - k * 1.1));
      });
    }
  }

  /** How far (sim u) the view leans from the party's middle (x, y) towards a leader waiting for them, eased. */
  towards(w: World, x: number, y: number, dt: number): { x: number; y: number } {
    let tx = 0, ty = 0;
    for (let n = 0; n < LEADERS.length; n++) {
      const i = leadBody(w, n), phase = leadPhase(w, n);
      if (i < 0 || phase !== LEAD_PHASE.lead) continue;
      const dx = w.bodies.x[i] - x, dy = w.bodies.y[i] - y, d = Math.hypot(dx, dy);
      if (d > LEAN_REACH || d < 1) continue;
      const u = Math.min(LEAN, d * LEAN_SHARE) / d;
      tx = dx * u; ty = dy * u;
    }
    const k = 1 - Math.exp(-dt * 1.5);
    this.lean.x += (tx - this.lean.x) * k; this.lean.y += (ty - this.lean.y) * k;
    return this.lean;
  }
}

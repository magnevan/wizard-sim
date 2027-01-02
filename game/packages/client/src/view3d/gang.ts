/**
 * What the highwaymen have with them and show of their plan (sim gang.ts): the rope between two ropers, slack while they run with it, straight
 * once it is taut, and on the ground for a moment when it is let go; the coach door in her hands, in the ground, and falling flat; and the captain's whistle.
 */
import * as THREE from 'three';
import { AI, ARCH, ARCHETYPES, EV, GANG, GANGS, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, NOW, PLAN, alive, charging, doorOf, gangNow, isCoachDoor, windupOf, type World } from '@wizard-sim/sim';
import doorUrl from '../../../../content/assets/goblins/coach-door.glb?url';
import { tag } from '../census';
import { modelLoader } from '../world/gltf';
import type { BodyFx } from './fx/infusion';
import { TickList } from './fx/tick-list';
import { GroundRings } from './ground-rings';

/** Their models, but for the crossbowman's moves (highwayman-moves.ts), as tools/sprites-3d/gang_moves.py made them. */
export const GANG_MODELS: Readonly<Partial<Record<number, string>>> = { [ARCH.crossbow]: 'gang-crossbow', [ARCH.roper]: 'gang-roper', [ARCH.doorwoman]: 'gang-doorwoman', [ARCH.fencer]: 'gang-fencer', [ARCH.captain]: 'gang-captain' };

type Ground = (x: number, y: number) => THREE.Vector3;
type At = (i: number) => readonly [number, number];

/** Pieces to a rope, its half thickness, and how high they hold it, u; how far it hangs through when it is slack, as a share of its length, and how far from the middle of him his fists are. */
const PIECES = 14, THICK = 0.055, HELD = 0.95, SHIN = 0.66, SAG = 0.16, FIST = 0.5;
/** s a rope lies there and a door lies flat once it is let go. */
const LIES = 0.9, FLAT = 1.6;
const ROPES = 6, DOORS = 6;
const WARN = new THREE.Color('#ffd76a'), CUT = new THREE.Color('#9fb4c8');

interface Fallen { x: number; y: number; x2: number; y2: number; at: number }
interface Door { tick: number; x: number; y: number; x2: number; y2: number }

export class GangView {
  private readonly group = tag(new THREE.Group(), 'effects');
  private readonly rope: THREE.InstancedMesh; private doors: THREE.InstancedMesh | null = null;
  private readonly rings = new GroundRings(6);
  private readonly o = new THREE.Object3D(); private readonly a = new THREE.Vector3(); private readonly b = new THREE.Vector3(); private readonly up = new THREE.Vector3(0, 1, 0);
  /** Ropes that were let go; doors that fell; whistles that went out or were cut short. */
  private readonly lies: Fallen[] = []; private readonly flat = new TickList<Door>((r) => r, () => FLAT); private readonly blown = new TickList<{ tick: number; x: number; y: number; cut: boolean }>((r) => r, () => 0.7); private read = -1;
  /** Where each pair's rope was drawn last, by its first roper. */
  private readonly last = new Map<number, Fallen>();

  constructor(parent: THREE.Object3D) {
    this.group.name = 'highwaymen';
    const make = (geo: THREE.BufferGeometry, mat: THREE.Material, most: number): THREE.InstancedMesh => { const m = new THREE.InstancedMesh(geo, mat, most); m.frustumCulled = false; m.count = 0; m.raycast = () => {}; m.castShadow = m.receiveShadow = true; this.group.add(m); return m; };
    this.rope = make(new THREE.CylinderGeometry(THICK, THICK, 1, 6), new THREE.MeshStandardMaterial({ color: '#e2c48a', roughness: 0.9 }), ROPES * PIECES * 2);
    void modelLoader().loadAsync(doorUrl).then(({ scene }) => scene.traverse((o) => { if (o instanceof THREE.Mesh) this.doors ??= make(o.geometry as THREE.BufferGeometry, o.material as THREE.Material, DOORS * 2); })).catch((e) => console.warn('no coach door to draw', e));
    this.group.add(this.rings.mesh);
    parent.add(this.group);
  }

  static shows(w: World): boolean { return !!w.gang; }
  hide(): void { this.group.visible = false; this.lies.length = 0; this.last.clear(); this.flat.reset(); this.blown.reset(); this.read = -1; }

  private strand(from: THREE.Vector3, to: THREE.Vector3, sag: number, n: number): number {
    const len = from.distanceTo(to), at = (k: number, v: THREE.Vector3): THREE.Vector3 => { v.lerpVectors(from, to, k); v.y = Math.max(v.y - 4 * k * (1 - k) * sag * len, Math.min(from.y, to.y) - HELD + THICK); return v; };
    for (let k = 0; k < PIECES && n < this.rope.instanceMatrix.count; k++) {
      const p = at(k / PIECES, this.a), q = at((k + 1) / PIECES, this.b), o = this.o;
      o.position.addVectors(p, q).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(this.up, q.clone().sub(p).normalize()); o.scale.set(1, p.distanceTo(q) * 1.02, 1); o.updateMatrix();
      this.rope.setMatrixAt(n++, o.matrix);
    }
    return n;
  }

  /** After each sim step, also one played again: what fell or was blown in it. */
  afterStep(w: World): void {
    const tick = w.clock[0];
    this.rewind(tick - 1); this.flat.prune(tick); this.blown.prune(tick);
    for (const e of w.events) {
      if (e.ev === EV.coachDoor && e.amount) this.flat.push({ tick, x: e.x, y: e.y, x2: e.x2 ?? 0, y2: e.y2 ?? 0 });
      if (e.ev === EV.whistle && e.amount) this.blown.push({ tick, x: e.x, y: e.y, cut: e.amount === 2 });
    }
  }
  /** The world was put back to `tick`. */
  rewind(tick: number): void { this.flat.rewind(tick); this.blown.rewind(tick); }

  sync(w: World, now: number, alpha: number, at: At, ground: Ground): void {
    const g = w.gang;
    if (!g) return;
    if (now < this.read - 0.5) { this.lies.length = 0; this.last.clear(); }
    this.group.visible = true;
    const b = w.bodies, wl = w.walls;
    this.read = now;

    let n = 0;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
      const j = g.with[i];
      if (j <= i || b.kind[i] !== KIND.enemy || b.kind[j] !== KIND.enemy || b.arch[i] !== ARCH.roper) continue;
      const is = gangNow(w, i, alpha), held = is?.does === GANGS.pulls || is?.does === GANGS.taut, [px, py] = at(i), [qx, qy] = at(j), apart = FIST / Math.max(1.2, Math.hypot(qx - px, qy - py));
      const ax = px + (qx - px) * apart, ay = py + (qy - py) * apart, bx = qx + (px - qx) * apart, by = qy + (py - qy) * apart;
      if (held) {
        const k = is!.does === GANGS.taut ? 1 : Math.min(1, is!.s / GANG.rope.pulls), h = HELD + (SHIN - HELD) * k, from = ground(ax, ay).clone(), to = ground(bx, by).clone();
        from.y += h; to.y += h;
        n = this.strand(from, to, SAG * (1 - k) * (1 - k), n);
        this.last.set(i, { x: ax, y: ay, x2: bx, y2: by, at: now });
      } else {
        const was = this.last.get(i);
        if (was) { this.lies.push({ ...was, at: now }); this.last.delete(i); }
      }
    }
    for (const [i, was] of this.last) if (was.at < now - 0.1) { this.lies.push({ ...was, at: now }); this.last.delete(i); }
    for (let q = this.lies.length - 1; q >= 0; q--) {
      const f = this.lies[q], s = now - f.at;
      if (s > LIES) { this.lies.splice(q, 1); continue; }
      const from = ground(f.x, f.y).clone(), to = ground(f.x2, f.y2).clone(), h = Math.max(THICK, SHIN - 6 * s * s);
      from.y += h; to.y += h;
      n = this.strand(from, to, 0, n);
    }
    this.rope.count = n; this.rope.instanceMatrix.needsUpdate = true;

    let d = 0;
    const put = (x: number, y: number, ex: number, ey: number, lift: number, lean: number): void => {
      if (d >= DOORS * 2 || !this.doors) return;
      const o = this.o, p = ground(x, y), q = this.a.copy(ground(x + ex, y + ey)), dx = q.x - p.x, dz = q.z - p.z;
      o.position.copy(p); o.position.y += lift; o.scale.set(1, 1, 1); o.rotation.set(0, Math.atan2(-dz, dx) + Math.PI, 0); o.rotateX(lean); o.updateMatrix();
      this.doors.setMatrixAt(d++, o.matrix);
    };
    for (let k = 0; k < MAX_WALLS; k++) {
      if (!isCoachDoor(w, k)) continue;
      const i = wl.owner[k], is = gangNow(w, i, alpha), [x, y] = at(i), stands = is?.does === GANGS.down, mx = (wl.x1[k] + wl.x2[k]) / 2, my = (wl.y1[k] + wl.y2[k]) / 2;
      const up = stands ? 0 : is?.does === GANGS.sets ? 1 - Math.min(1, is.s / GANG.door.sets) ** 2 : is?.does === GANGS.lifts ? Math.min(1, is.s / GANG.door.lifts) : 1;
      // (in her hands it goes with her as she is drawn, not as the sim last had her)
      const [ox, oy] = stands ? [0, 0] : [x - b.x[i], y - b.y[i]];
      put(mx + ox, my + oy, wl.x2[k] - wl.x1[k], wl.y2[k] - wl.y1[k], 0.34 * up, -0.1 * (1 - up));
    }
    for (const f of this.flat.items) {
      const s = Math.max(0, (w.clock[0] - f.tick + alpha) / 60);
      put(f.x, f.y, f.x2, f.y2, 0.08 - 0.3 * Math.max(0, s - FLAT + 0.4), (Math.PI / 2) * Math.min(1, (s / 0.35) ** 2));
    }
    if (this.doors) { this.doors.count = d; this.doors.instanceMatrix.needsUpdate = true; }

    this.rings.begin();
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
      const is = b.kind[i] === KIND.enemy && b.arch[i] === ARCH.captain ? gangNow(w, i, alpha) : null;
      if (is?.does === GANGS.whistles) { const k = is.s / GANG.plans.whistles, [x, y] = at(i); this.rings.add(ground(x, y), 1.9, WARN, 0.9, k, 0.35, 1, 0.08); }
    }
    for (const q of this.blown.items) {
      const s = Math.max(0, (w.clock[0] - q.tick + alpha) / 60);
      if (s < 0.7) this.rings.add(ground(q.x, q.y), q.cut ? 1.9 * (1 - s) : 1.9 + s * 16, q.cut ? CUT : WARN, 0.8 * (1 - s / 0.7), 0, 0, 1, 0.05);
    }
    this.rings.end();
  }
}

/** Where on their clips, s: a call's arm is out, and back down; the whistle is blown; a step leaves the ground, and lands; a lunge is wound up, out, and how long it holds; her door is down, and up. */
const CLIP = { out: 0.72, back: 1, blown: 0.8, lowered: 1.6, leaves: 0.09, lands: 0.32, wound: 0.42, lunged: 0.54, holds: 0.95, set: 0.5, lifted: 0.53 } as const;
/** Her palms on the door she carries: ahead, up and to either side of her, u. */
const PALMS = { ahead: 0.74, up: 1.3, side: 0.62 } as const;

/** What one of them plays for what they are at; null: what any body would. */
export function gangBodyFx(w: World, i: number, alpha: number): BodyFx | null {
  const g = w.gang, b = w.bodies, arch = b.arch[i];
  if (!g || b.kind[i] !== KIND.enemy || !GANG_MODELS[arch] || !alive(w, i) || b.frozen[i] || b.stun[i] > 0 || b.down[i] > 0) return null;
  const is = gangNow(w, i, alpha), still: BodyFx = { lift: 0, lean: 0, away: [1, 0], flash: 0 }, s = is?.s ?? 0;
  const plays = (move: string, t: number, more?: Partial<BodyFx>): BodyFx => ({ ...still, move, t, loop: false, ...more });
  switch (is?.does) {
    case GANGS.calls: return plays('call', Math.min(1, s / GANG.plans.calls) * CLIP.out);
    case GANGS.whistles: return plays('whistle', Math.min(1, s / GANG.plans.whistles) * CLIP.blown);
    case GANGS.looks: return { ...still, glance: 0.9 * Math.sin(s * 8 + i) };
    case GANGS.pulls: return plays('pull', s);
    case GANGS.taut: return plays('hold', s, { loop: true, walk: 'legs' });
    case GANGS.braces: return plays('step', Math.min(1, s / GANG.step.tell) * CLIP.leaves);
    case GANGS.steps: return plays('step', CLIP.leaves + Math.min(1, s / GANG.step.goes) * (CLIP.lands - CLIP.leaves), { soft: 0.02 });
    case GANGS.sets: return plays('set', Math.min(1, s / GANG.door.sets) * CLIP.set);
    case GANGS.lifts: return plays('lift', Math.min(1, s / GANG.door.lifts) * CLIP.lifted);
  }
  // the arm comes down again while he is on his way already
  const since = (g.now[NOW.t] + alpha) / 60, whistled = g.now[NOW.plan] === PLAN.whistle;
  if (!is && b.ai[i] === AI.approach && g.now[NOW.caller] === i && g.now[NOW.told] && g.now[NOW.plan] !== PLAN.rush) {
    const t = (whistled ? CLIP.blown : CLIP.out) + since;
    if (t < (whistled ? CLIP.lowered : CLIP.back)) return plays(whistled ? 'whistle' : 'call', t, { walk: 'legs' });
  }
  if (arch === ARCH.doorwoman && b.ai[i] === AI.approach && doorOf(w, i) >= 0 && is?.does !== GANGS.down) return { ...still, hold: { left: [PALMS.ahead, PALMS.up, -PALMS.side], right: [PALMS.ahead, PALMS.up, PALMS.side] } };
  if (arch === ARCH.fencer && (charging(w, i) || b.ai[i] === AI.dash)) {
    const t = (b.aiT[i] + alpha) / 60;
    return b.ai[i] === AI.dash ? plays('lunge', Math.min(CLIP.holds, CLIP.wound + t), { soft: 0.02 }) : plays('lunge', Math.min(1, t / (ARCHETYPES[arch].charge!.windup || windupOf(w, i))) * CLIP.wound);
  }
  return null;
}

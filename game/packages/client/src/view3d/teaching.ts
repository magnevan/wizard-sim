/**
 * Graduation in the start court as seen (sim teaching.ts): the lanterns on the bench, one for each graduate, lit as they walk up to it, surging and
 * bursting; the court lamps dying after them one by one; the birds that go up; and the people there (scenery: they block
 * nothing). All of it is read from w.teach, so a rollback or a late joiner sees the same.
 */
import * as THREE from 'three';
import { HOME, LESSON, LESSON_PHASE, LESSON_SEAT, T, TS, benchAt, byRing, called, goingHome, homeLamp, lanternFor, markerOf, nearestSeat, speakingFor, standAt, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { TEAMS } from '../art/px';
import { instance, litLook, model, pose, type Inst } from '../art/model-pose';
import { smokeMesh } from '../world/kit-smoke';
import { BODY_SCALE } from './bodies';

const WARM = 0xffc878, AMBER = 0xff8a1a, FLAME = 0xffe9a4, VIOLET = 0xb070ff, HOT = new THREE.Color(0x8a24ff);
/** cd: the light of the lanterns the wizards have lit again, on the bench, their robes and the paving. */
const OWN = 42, EMBER = 0xff9a44, LIT = 0xffc050;
/** u: a court lamp's glass above the ground and the smoked pane over it, and how far north of its marker the bench stands. */
export const LAMP_Y = 4.86, BENCH_NORTH = 5;
const PANE = [0.54, 0.74, 0.54] as const;
export const COURT_LAMPS = 4;
/** u from the ground to the glass of the bench's lanterns (LESSON.lamps has where they are). The first graduate's, then one for each seat; the model's sixth, the second graduate's, stays dark. */
export const GLASS_Y = 2.3;
/** A lantern's six panes: how far out from its middle (just proud of the model's own), and how wide and tall. */
const PANES = { out: 0.375, wide: 0.29, tall: 0.6 } as const;
/** u the camera looks ahead to the bench while a wizard waits south of the star, how far south of its aim anyone may end up (the rune panel is there), and how quickly it eases (1/s). */
const LOOK = 3.5, SOUTH_ROOM = 6.5, LOOK_EASE = 1.6;
/** s the last lantern burns steady before they surge. */
const STEADY = 0.8;
/** s after the burst the nearest lamp dies, and between one lamp and the next. */
const LAMP_FIRST = 0.15, LAMP_NEXT = 0.28;
/** u from the bench: with no wizard this near, nothing but the dead lamps' covers is drawn or posed. */
const SEEN = 45;
/** s the burst's flash and ring last, and its sparks. u the ring reaches. */
const FLASH_S = 0.5, SPARK_S = 1.1, BURST_R = 6;
const SPARKS = 120;
/** The birds: how many, s they are seen for, and where they sit until then, u from the bench (the founder's shoulders and the roof's edge behind). */
const BIRDS = 14, BIRD_S = 5;

/**
 * Who stands in the court: a model, where from the bench marker (u), its clip until the lanterns burst and the one after, how
 * far they step back at the burst, and the stretch of their cheer (its first second in the clip, and how long). The teacher's place is the sim's (speakers.ts).
 */
const PEOPLE: readonly { slug: string; move: string; after: string; dx: number; dy: number; back: number; cheer?: readonly [number, number]; who?: 'teacher'; mirror?: boolean }[] = [
  // the teacher, reading her list between the statue and the lanterns; mirrored, so that the hand she holds out is on the lanterns' side
  { slug: 'master', move: 'read', after: 'read', dx: 0, dy: 0, back: 0, who: 'teacher', mirror: true },
  // two graduates, one each side of the star in the floor (its middle is 11 u west of the bench and 3 south)
  { slug: 'graduate-1', move: 'watch', after: 'after', dx: -18.2, dy: 3.2, back: 1.8, cheer: [4.6, 3.6] },
  { slug: 'graduate-2', move: 'watch', after: 'after', dx: -3.4, dy: 3.2, back: 1.8, cheer: [0.3, 2.6] },
];
/** The first graduate, the one by the bench; u/s she walks up to her lantern and back, and s she stands at it once it has lit for her. */
const FIRST = 2, WALKS = 3.2, STANDS = 2.4;
/** Where she is on that walk, `clock` s into the morning: u from her place (x and y), how far that is, and whether she is on her way up (1), or back (-1). */
function herWalk(clock: number): { dx: number; dy: number; u: number; way: 1 | 0 | -1 } {
  const { dx, dy } = PEOPLE[FIRST], tx = LESSON.lamps[0] - dx, ty = LESSON.front - dy, far = Math.hypot(tx, ty), takes = far / WALKS, s = clock - LESSON.first;
  const u = Math.max(0, s < 0 ? far + s * WALKS : far - Math.max(0, s - STANDS) * WALKS);
  return { dx: (tx / far) * u, dy: (ty / far) * u, u, way: s > -takes && s < 0 ? 1 : s > STANDS && s < STANDS + takes ? -1 : 0 };
}
/** Where the two graduates stand (sim u) until they are sent, and for the first of their run, while they are still about there. */
export function graduateSpots(w: World): [number, number][] {
  const c = w.teach, at = c && benchAt(w);
  if (!c || !at || (c.state[TS.phase] === LESSON_PHASE.dead && c.state[TS.t] >= T(LESSON.run + 2))) return [];
  // (at the burst each steps back, away from the bench: `back` u)
  const burst = c.state[TS.phase] !== LESSON_PHASE.on;
  const walk = herWalk(c.state[TS.clock] / T(1));
  return PEOPLE.filter((p) => p.back).map((p) => {
    const k = burst ? p.back / (Math.hypot(p.dx, p.dy + BENCH_NORTH) || 1) : 0, on = p === PEOPLE[FIRST] ? walk : { dx: 0, dy: 0 };
    return [at.x + p.dx * (1 + k) + on.dx, at.y + p.dy + (p.dy + BENCH_NORTH) * k + on.dy];
  });
}
/** Where the graduates run once they are sent, u from the bench marker: out of the court, round to the gate hall and in at its door; how fast (u/s), and s until both are in.
 * Each keeps to their own side of the way, LANE u off its middle (the young guard runs up the middle), closing to DOOR at the hall, and whoever starts second is PACE u behind as they come together. */
const RUN_OUT = [[-10.8, 19.4], [-11.8, 26.9], [-14.3, 30.9], [-18.3, 33.4], [-38.8, 34.4], [-41.8, 37.4], [-41.8, 46], [-43.8, 54.4], [-43.8, 73.4]] as const, RUN_SPEED = 6.4, RUN_S = 18, LANE = 2.1, DOOR = 0.75, PACE = 2.2;
/** Half-life (s) of the blend from one of their moves into the next, and how fast they turn (per s). */
const BLEND = 0.1, TURN = 7;
/** s into the teacher's gesture, `s` after she began: her open hand is out from OUT to BACK of the clip, and she holds it there. */
const OUT = 1, BACK = 1.7, HOLD = 1.6;
const held = (s: number): number => s < OUT ? s : s < OUT + HOLD ? OUT + (BACK - OUT) * (s - OUT) / HOLD : s - OUT - HOLD + BACK;
/** The way the teacher stands turned while she reads: to the star, south and a little west. */
const CALM = Math.PI * 0.62;

/** A soft round spot, made once: the halo every glow here is. */
export function halo(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** How bright a wizard's own lantern is, `s` s after it lit (negative: dark): it catches and sputters for a second, then swells over 1 and holds at 1. */
export function lanternLevel(s: number): number {
  if (s < 0) return 0;
  const steady = Math.min(1, Math.max(0, (s - 0.85) / 0.5)), swell = 0.35 * Math.exp(-(((s - 1.45) / 0.3) ** 2));
  return (1 - steady) * (0.22 + 0.14 * Math.sin(s * 23) + 0.08 * Math.sin(s * 41)) + steady + swell;
}

/** A lantern's lit panes as one shape: all six, or without the `gone` that stayed broken. */
function lanternPanes(gone: readonly number[] = []): THREE.BufferGeometry {
  const at: number[] = [], h = PANES.tall / 2;
  for (let k = 0; k < 6; k++) {
    if (gone.includes(k)) continue;
    const a = (k + 0.5) * Math.PI / 3, c = Math.cos(a), s = Math.sin(a), x = c * PANES.out, z = s * PANES.out, dx = -s * PANES.wide / 2, dz = c * PANES.wide / 2;
    const p = [[x - dx, -h, z - dz], [x + dx, -h, z + dz], [x + dx, h, z + dz], [x - dx, h, z - dz]];
    for (const n of [0, 1, 2, 0, 2, 3]) at.push(...p[n]);
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
}

/** Has the court lamp at m been lit again on the way back (sim homecoming.ts; its light is view3d/homecoming.ts's)? */
function relit(w: World, m: { x: number; y: number }): boolean {
  if (!goingHome(w)) return false;
  const k = HOME.lamps.findIndex((g) => g.some((p) => { const [x, y] = byRing(w, p); return Math.hypot(x - m.x, y - m.y) < 1; }));
  return k >= 0 && homeLamp(w, k) >= 0;
}

/** The camera looks a little toward the lanterns until the court's lamps are out, for whoever stands south of the star. */
export class CourtLook {
  private north = 0;
  private def: World['def'] | null = null;
  /** u north of the followed wizards' middle (at `cy`, who reach `half` u either way of it) to aim; dt in real seconds. */
  frame(w: World, cy: number, half: number, dt: number): number {
    const c = w.teach, at = c && benchAt(w), waits = !!c && (c.state[TS.phase] !== LESSON_PHASE.dead);
    const to = at && waits && c.state[TS.clock] && cy < at.y + LESSON.out ? Math.max(0, Math.min(LOOK, SOUTH_ROOM - half, cy - at.y - LESSON.star[1])) : 0;
    this.north += (to - this.north) * (this.def === w.def ? 1 - Math.exp(-Math.min(0.1, Math.max(0, dt)) * LOOK_EASE) : 1);
    if (!to && this.north < 1e-3) this.north = 0;
    this.def = w.def;
    return this.north;
  }
}

interface Extra { holder: THREE.Group; inst: Inst; face: number }

/** RUN_OUT, `side` u to the right of its middle as they run. */
const lane = (way: -1 | 1): (readonly [number, number])[] => RUN_OUT.map(([x, y], k) => {
  const side = way * (k < RUN_OUT.length - 2 ? LANE : DOOR);
  const [ax, ay] = RUN_OUT[Math.max(0, k - 1)], [bx, by] = RUN_OUT[Math.min(RUN_OUT.length - 1, k + 1)], l = Math.hypot(bx - ax, by - ay);
  return [x - (by - ay) / l * side, y + (bx - ax) / l * side];
});
const LANES = [lane(1), lane(-1)];
/** A point `d` u along lane `way` from (x, y), and the way it goes there; undefined past its end. */
function runOut(way: readonly (readonly [number, number])[], at: { x: number; y: number }, x: number, y: number, d: number): { x: number; y: number; face: number } | undefined {
  for (const [ox, oy] of way) {
    const tx = at.x + ox, ty = at.y + oy, l = Math.hypot(tx - x, ty - y), face = Math.atan2(ty - y, tx - x);
    if (d <= l) return { x: x + (tx - x) * d / l, y: y + (ty - y) * d / l, face };
    d -= l; x = tx; y = ty;
  }
  return undefined;
}

/**
 * Where graduate n (0 or 1), who stood at (x, y) once they had stepped back, is `ran` s after they were sent, u from the
 * bench marker `at`: undefined before they set off (`gone` 0) and once they are in at the gate hall.
 */
export function graduateRun(n: number, at: { x: number; y: number }, ran: number): { x: number; y: number; face: number; gone: number } | undefined {
  const from = PEOPLE.slice(1).map((p) => { const k = 1 + p.back / Math.hypot(p.dx, p.dy + BENCH_NORTH); return [at.x + p.dx * k, at.y + (p.dy + BENCH_NORTH) * k - BENCH_NORTH] as const; });
  const [first, own] = [from[0], from[n]].map(([x, y], k) => Math.hypot(at.x + LANES[k && n][0][0] - x, at.y + LANES[k && n][0][1] - y));
  const gone = ran * RUN_SPEED - (n ? Math.max(0, first + PACE - own) : 0), run = gone > 0 ? runOut(LANES[n], at, from[n][0], from[n][1], gone) : undefined;
  return run && { ...run, gone };
}

export class TeachView {
  private readonly group = tag(new THREE.Group(), 'effects');
  private readonly lamps: THREE.Sprite[] = [];
  /** Smoked glass over each lantern's lit panes, once it is out (the kit's lanterns share one lit material). */
  private readonly panes: THREE.Mesh[] = [];
  /** The panes stay in the scene when the party walks off, so a dead lamp never shows lit again. */
  private readonly covers = tag(new THREE.Group(), 'effects');
  /** The lamps' markers and the order they die in, nearest the bench first: fixed for a room. */
  private order: { def: World['def']; at: ({ x: number; y: number } | undefined)[]; rank: number[] } | null = null;
  /** Each lantern's light: its glass, and the halo round it. */
  private readonly glass: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly halos: THREE.Sprite[] = [];
  /** What a lantern is lit by in the morning, and once it has been burst and lights again (sim homecoming.ts). */
  private readonly whole = lanternPanes();
  private readonly mended = lanternPanes([2]);
  private readonly spots: THREE.Vector3[] = [];
  private readonly flash: THREE.Sprite;
  private readonly wave: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly sparks: THREE.InstancedMesh;
  private readonly smoke = smokeMesh({ z: 0, r: 0.12, puffs: 12, life: 5, rise: 2.6, drift: 0.9, grow: 1, lit: '#b9b0aa', shade: '#4b4650' }, 1 / 0.6);
  private readonly birds: THREE.InstancedMesh;
  private readonly light = new THREE.PointLight(VIOLET, 0, 18, 1.5);
  private readonly extras: (Extra | null)[] = PEOPLE.map(() => null);
  private peopleAt = 0;
  private readonly at = new THREE.Object3D();
  private readonly mid = new THREE.Vector3();
  private readonly turn = new THREE.Matrix4();
  private readonly fold = new THREE.Matrix4();

  constructor(private readonly parent: THREE.Object3D) {
    const map = halo();
    const glow = (color: number): THREE.Sprite => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      this.group.add(s);
      return s;
    };
    // on sunlit paving added light washes to white, so the burst's ring and sparks paint their violet over it
    const paint = (color: number) => new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, toneMapped: false });
    const smoked = new THREE.MeshStandardMaterial({ color: 0x1b1612, roughness: 0.35, metalness: 0.2 });
    const pane = new THREE.BoxGeometry(...PANE);
    for (let k = 0; k < COURT_LAMPS; k++) {
      this.lamps.push(glow(WARM));
      const d = new THREE.Mesh(pane, smoked);
      this.panes.push(d);
      this.covers.add(d);
    }
    this.flash = glow(0x9a4cff);
    for (let k = 0; k < LESSON.lamps.length; k++) {
      const g = new THREE.Mesh(this.whole, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
      this.glass.push(g);
      this.group.add(g);
      // laid over what is behind it, not added to it: added light washes out on stone in the sun
      const h = glow(WARM);
      h.material.blending = THREE.NormalBlending; h.material.toneMapped = false;
      this.halos.push(h);
    }
    this.wave = new THREE.Mesh(new THREE.RingGeometry(0.78, 1, 64).rotateX(-Math.PI / 2), paint(0x8a3cff));
    this.sparks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.11, 0.11), paint(0xffffff), SPARKS);
    this.sparks.frustumCulled = false;
    // violet sparks, and every third a bit of hot glass
    for (let i = 0; i < SPARKS; i++) this.sparks.setColorAt(i, new THREE.Color(i % 3 ? 0x9a34ff : 0xffe2a0));
    // half a dove, its body and one wing: a bird is two, folding about the line between them
    const wing = new THREE.BufferGeometry();
    wing.setAttribute('position', new THREE.Float32BufferAttribute([0.46, 0, 0, -0.5, 0, 0, 0, 0, 0.13, 0.24, 0, 0.04, -0.2, 0, 0.04, 0.02, 0.05, 0.52, -0.2, 0, 0.04, -0.24, 0, 0.92, 0.02, 0.05, 0.52], 3));
    this.birds = new THREE.InstancedMesh(wing, new THREE.MeshBasicMaterial({ color: 0xf6f1e6, side: THREE.DoubleSide }), BIRDS * 2);
    this.birds.frustumCulled = false;
    this.group.add(this.wave, this.sparks, this.smoke, this.birds);
    // in the scene for good and only ever dimmed: a change in the light count recompiles every lit material
    parent.add(tag(this.light, 'effects'));
  }

  /** `covers` too: false while the party is only away, true when the world has no teaching court. */
  hide(covers = true): void {
    this.group.removeFromParent();
    this.light.intensity = 0;
    if (covers) this.covers.removeFromParent();
  }

  /** `ground` turns a sim point into the scene position of the ground there; `now` is the page's clock (ms). */
  sync(w: World, now: number, ground: (x: number, y: number) => THREE.Vector3): void {
    const c = w.teach, at = c && benchAt(w);
    if (!c || !at) { this.hide(); return; }
    const phase = c.state[TS.phase], t = now / 1000;
    // s since the lanterns began to fail, and since they burst (negative: not yet), and since the graduates were sent
    const dying = phase === LESSON_PHASE.dying ? c.state[TS.t] / T(1) : phase === LESSON_PHASE.dead ? LESSON.dies + c.state[TS.t] / T(1) : -1;
    const since = dying < 0 ? -1 : dying - LESSON.burst, over = phase === LESSON_PHASE.dead && c.state[TS.t] >= T(LESSON.over);
    const ran = phase === LESSON_PHASE.dead ? c.state[TS.t] / T(1) - LESSON.run : -1;
    const near = w.seats.active.some((on, i) => on && Math.hypot(w.bodies.x[i]! - at.x, w.bodies.y[i]! - at.y) < SEEN);
    if (!near && !(ran > 0 && ran < RUN_S)) { this.hide(false); return; }
    if (!this.group.parent) this.parent.add(this.group);
    if (!this.covers.parent) this.parent.add(this.covers);
    const chokes = dying >= 0 && since < 0, k = chokes ? Math.max(0, (dying - STEADY) / (LESSON.burst - STEADY)) : 0;
    const bench = ground(at.x, at.y - BENCH_NORTH);
    const clock = c.state[TS.clock] / T(1), home = goingHome(w);

    // the lit lanterns: warm, then brighter and quicker, violet, and nothing once they have burst
    this.spots.length = 0;
    let burns = 0;
    // (none for the first graduate, if somebody walked out before her turn)
    const failed = dying < 0 ? Infinity : clock - dying, calls = phase === LESSON_PHASE.on && called(w);
    this.glass.forEach((g, n) => {
      // s since it lit (negative: not yet)
      const seat = n - 1, lit = n === 0 ? (failed < LESSON.first ? -1e3 : clock - LESSON.first) : c.lit[seat] ? clock - c.lit[seat] / T(1) : -1e3, on = clock > 0 && lit >= 0, h = this.halos[n];
      g.position.set(bench.x + LESSON.lamps[n], bench.y + GLASS_Y, bench.z);
      // behind the lantern, as seen from the camera, so that its frame stays dark against the glow
      h.position.copy(g.position); h.position.y -= 0.1; h.position.z -= 0.55;
      // the opening over, the first graduate's is lit when they come, and each wizard's own lights again as they walk up to it
      const again = !home ? -1 : n === 0 ? homeLamp(w, HOME.lamps.length - 2) : lanternFor(w, seat);
      g.geometry = home ? this.mended : this.whole;
      if (again >= 0) {
        g.visible = h.visible = true;
        // (a wizard's own is the brightest thing there; the first graduate's only burns)
        const level = n ? lanternLevel(again) : 0.6;
        g.material.color.set(LIT).multiplyScalar(0.4 + 1.1 * Math.min(1, level)); g.material.opacity = 0.95; g.scale.setScalar(1);
        h.material.color.set(AMBER); h.material.opacity = Math.min(1, 0.9 * level); h.scale.setScalar(2.2 + 1.6 * level);
        if (n) { this.spots.push(g.position); burns += level; }
        return;
      }
      // a wizard who has been called sees which is theirs: a slow glint in their hat's colour
      const theirs = n > 0 && (home ? w.seats.active[seat] === 1 : !on && calls && !!(c.seat[seat] & LESSON_SEAT.in));
      g.visible = h.visible = theirs || (on && since < 0);
      if (theirs) {
        const glint = 0.5 + 0.5 * Math.sin(t * 3.2);
        g.material.color.set(TEAMS[seat % TEAMS.length].main); g.material.opacity = 0.35 + 0.35 * glint;
        h.material.color.set(TEAMS[seat % TEAMS.length].main); h.material.opacity = 0.25 + 0.4 * glint;
        g.visible = !home;   // (at the end a dark glass with a coloured rim, so that nobody takes it for lit)
        g.scale.setScalar(1); h.scale.setScalar(1.7);
      }
      if (!on || theirs) return;
      g.material.opacity = 0.95;
      this.spots.push(g.position);
      if (since >= 0) return;
      const beat = chokes ? Math.abs(Math.sin(dying * dying * 9 + n)) : 0, pop = Math.max(0, 1 - lit / 0.6);
      g.material.color.set(FLAME).lerp(HOT, k * (0.55 + 0.45 * beat));
      g.scale.setScalar(1 + 0.25 * k * beat);
      h.material.color.set(AMBER).lerp(HOT, k);
      h.material.opacity = 0.85 + 0.15 * k;
      h.scale.setScalar(2.6 + 3 * pop + k * (1.4 + 1.6 * beat));
    });
    const mid = this.mid.set(bench.x, bench.y + GLASS_Y, bench.z);
    if (this.spots.length) { mid.set(0, 0, 0); for (const p of this.spots) mid.add(p); mid.divideScalar(this.spots.length); }
    this.light.position.copy(mid); this.light.position.z += 1.2;
    this.light.color.set(since < 0 ? WARM : VIOLET).lerp(HOT, k);
    if (home) { this.light.color.set(EMBER); this.light.intensity = OWN * Math.min(1.6, burns); this.light.position.y += 0.6; this.light.position.z += 0.5; }
    else this.light.intensity = since < 0 ? (this.spots.length ? 14 + 50 * k : 0) : Math.max(0, 1 - since / FLASH_S) * 160;

    this.burst(mid, bench.y, since);
    this.smoke.visible = since > 0.3 && !over;
    this.smoke.position.copy(mid);
    this.flock(bench, since);

    if (this.order?.def !== w.def) {
      const lamps = Array.from({ length: COURT_LAMPS }, (_, n) => markerOf(w.def, `start--court-lamp-${n}`));
      const far = (m: { x: number; y: number } | undefined) => (m ? Math.hypot(m.x - at.x, m.y - (at.y - BENCH_NORTH)) : 1e9);
      this.order = { def: w.def, at: lamps, rank: lamps.map((m) => lamps.filter((o) => far(o) < far(m)).length) };
    }
    const { rank } = this.order;
    this.order.at.forEach((m, n) => {
      const s = this.lamps[n], d = this.panes[n], left = m ? LAMP_FIRST + rank[n] * LAMP_NEXT - since : 0;
      const out = since >= 0 && left <= 0 && !(m && relit(w, m));
      // the next to go stutters first
      const stutter = since >= 0 && !out && left < 0.2 && Math.sin(t * 60) < 0;
      s.visible = !!m && !out && !stutter && !goingHome(w);
      d.visible = !!m && (out || stutter);
      if (!m) return;
      s.position.copy(ground(m.x, m.y)); s.position.y += LAMP_Y;
      s.scale.setScalar(1.7);
      s.material.opacity = 0.85;
      d.position.copy(s.position);
    });

    this.people(w, at, t, dying, since, ran, clock, ground);
  }

  /** The flash, the ring along the ground (at height `floor`) and the sparks from each lit lantern, `since` s after the burst. */
  private burst(mid: THREE.Vector3, floor: number, since: number): void {
    const flash = since >= 0 && since < FLASH_S, u = since / FLASH_S;
    this.flash.visible = this.wave.visible = flash;
    if (flash) {
      this.flash.position.copy(mid); this.flash.position.y += 0.7; this.flash.position.z += 1;
      this.flash.scale.setScalar(6 + 10 * u);
      this.flash.material.opacity = 1 - u * u;
      this.wave.position.set(mid.x, floor + 0.25, mid.z);
      this.wave.scale.setScalar(1 + (BURST_R - 1) * u);
      this.wave.material.opacity = 0.9 * (1 - u);
    }
    const s = since / SPARK_S;
    this.sparks.visible = s >= 0 && s < 1;
    if (!this.sparks.visible) return;
    for (let i = 0; i < SPARKS; i++) {
      const from = this.spots.length ? this.spots[i % this.spots.length] : mid;
      // spread by the golden angle, each with its own speed and lift
      const a = i * 2.39996, v = 3 + 4 * ((i * 0.618) % 1), up = 2 + 6 * ((i * 0.377) % 1);
      const x = Math.cos(a) * v * since, z = Math.sin(a) * v * since, y = Math.max(floor + 0.15 - from.y, up * since - 7 * since * since);
      this.at.position.set(from.x + x, from.y + y, from.z + z);
      this.at.lookAt(from);
      this.at.rotateY(Math.PI / 2);
      this.at.scale.setScalar(1 - s);
      this.at.updateMatrix();
      this.sparks.setMatrixAt(i, this.at.matrix);
    }
    this.sparks.instanceMatrix.needsUpdate = true;
  }

  /** The birds going up at the burst: off the founder's statue and the roof's edge, away over the court. */
  private flock(bench: THREE.Vector3, since: number): void {
    this.birds.visible = since >= 0 && since < BIRD_S;
    if (!this.birds.visible) return;
    for (let i = 0; i < BIRDS; i++) {
      const r = (n: number) => (i * n) % 1, late = 0.35 * r(0.618), s = Math.max(0, since - late), u = Math.min(1, s / 0.7), go = s * u;
      // each its own way, east or west and toward the open side, climbing as it goes
      const a = (i % 2 ? 0.25 : 0.75) * Math.PI + (r(0.414) - 0.5) * 1.1, v = 7 + 4 * r(0.732);
      const x = bench.x - 10.8 + (r(0.382) - 0.5) * (i < 5 ? 2 : 20), y = bench.y + (i < 5 ? 5.5 : 6.5) + go * (1.6 + 1.2 * r(0.271)), z = bench.z + (i < 5 ? 0 : -2.4);
      const flap = s ? Math.sin(s * (26 + 6 * r(0.5)) + i) * 0.6 + 0.2 : 1.2;
      for (let side = 0; side < 2; side++) {
        this.at.position.set(x + Math.cos(a) * v * go, y, z + Math.sin(a) * v * go);
        this.at.scale.set(1, 1, side ? -1 : 1);
        this.birds.setMatrixAt(i * 2 + side, this.turn.makeRotationY(-a).setPosition(this.at.position).multiply(this.fold.makeRotationX(side ? flap : -flap)).scale(this.at.scale));
      }
    }
    this.birds.instanceMatrix.needsUpdate = true;
  }

  private people(w: World, at: { x: number; y: number }, t: number, dying: number, since: number, ran: number, clock: number, ground: (x: number, y: number) => THREE.Vector3): void {
    const said = speakingFor(w, 'teacher'), speaking = said >= 0, turn = 1 - Math.exp(-TURN * Math.min(0.1, Math.max(0, t - this.peopleAt)));
    this.peopleAt = t;
    const hadHers = dying < 0 || clock - dying >= LESSON.first;   // not if somebody walked out before the first graduate's turn
    PEOPLE.forEach((p, n) => {
      const m = model(p.slug);
      if (!m) return; // still loading
      let e = this.extras[n];
      if (!e) {
        const inst = instance(p.slug, m, litLook), holder = tag(new THREE.Group(), 'bodies');
        inst.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        holder.scale.set(p.mirror ? -BODY_SCALE : BODY_SCALE, BODY_SCALE, BODY_SCALE);
        holder.add(inst.root);
        this.group.add(holder);
        e = this.extras[n] = { holder, inst, face: NaN };
      }
      // away from the bench: a quick step at the burst, and they stay back
      const stand = p.who && standAt(w.def, p.who, 'calm'), dx = stand ? stand[0] - at.x : p.dx, dy = stand ? stand[1] - at.y : p.dy;
      const bx = dx, by = dy + BENCH_NORTH, away = Math.hypot(bx, by) || 1;
      const u = p.back && since > 0 ? Math.min(1, since / 0.6) : 0, step = p.back * u * (2 - u);
      let x = at.x + dx + (bx / away) * step, y = at.y + dy + (by / away) * step;
      const walk = n === FIRST ? herWalk(clock) : undefined;
      if (walk) { x += walk.dx; y += walk.dy; }
      // sent to the gate, they are off, the second a little after the first
      const run = p.back && ran > 0 ? graduateRun(n - 1, at, ran) : undefined, gone = run?.gone ?? 0;
      e.holder.visible = !p.back || ran < RUN_S / 2 || !!run;
      if (!e.holder.visible) return;
      if (run) { x = run.x; y = run.y; }
      e.holder.position.copy(ground(x, y));
      e.holder.updateMatrixWorld(true);
      // the graduates watch the bench; the teacher stands turned to the star, and looks up from her list to speak, to the nearest wizard
      const listener = speaking && !p.back ? nearestSeat(w, x, y) : -1;
      const face = run ? run.face : walk?.way ? Math.atan2(walk.dy * walk.way, walk.dx * walk.way) : walk?.u ? -Math.PI / 2 : p.back ? Math.atan2(-by, -bx) : listener >= 0 ? Math.atan2(w.bodies.y[listener] - y, w.bodies.x[listener] - x) : CALM;
      e.face = Number.isNaN(e.face) ? face : e.face + Math.atan2(Math.sin(face - e.face), Math.cos(face - e.face)) * turn;
      // a cheer for the first graduate's lantern, and for the first wizard's
      // (the count from the first wizard's stops as the lanterns begin to fail; the cheer goes on)
      const first = w.teach!.state[TS.first], hers = clock - LESSON.first, ours = first ? first / T(1) + Math.max(0, dying) : -1;
      const cheers = (s: number) => s > 0 && s < p.cheer![1];
      const joy = p.cheer && since < 0 ? (hadHers && cheers(hers) ? hers : cheers(ours) ? ours : undefined) : undefined;
      const stepping = u > 0 && u < 1, move = run ? 'run' : stepping || walk?.way ? 'walk' : joy !== undefined ? 'cheer' : speaking && !p.back ? 'say' : since > 0 ? p.after : p.move;
      const clip = m.meta.clips[move], dur = clip?.duration ?? 1;
      let time = move === 'say' ? held(said / T(1)) : t + n * 0.7;   // she starts the gesture as she starts the line
      if (joy !== undefined) time = p.cheer![0] + joy;
      if (walk?.way) time = dur * (walk.way > 0 ? walk.u : -walk.u) / ((clip?.stride ?? 1) * BODY_SCALE);
      if (run) time = dur * gone / ((clip?.stride ?? 1) * BODY_SCALE);
      else if (stepping) time = -dur * step / ((clip?.stride ?? 1) * BODY_SCALE);   // the walk run backwards, as far as the feet carry them
      pose(e.inst, m, { move, t: ((time % dur) + dur) % dur, face: p.mirror ? Math.PI - e.face : e.face, flash: false, hl: BLEND, now: t }, `court ${p.slug}`);
    });
  }
}

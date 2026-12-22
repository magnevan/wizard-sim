/**
 * The teaching court as seen (sim teaching.ts): the bench machine choking, bursting and smoking, the court lamps dying
 * after it one by one, and the people there (scenery: they block nothing). All of it
 * is read from w.teach, so a rollback or a late joiner sees the same. Placeholder effects until the court has its own art.
 */
import * as THREE from 'three';
import { LESSON, LESSON_PHASE, LESSON_SEAT, MAX_SEATS, T, TS, benchAt, captionNow, captionTime, markerOf, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { instance, litLook, model, pose, type Inst } from '../art/model-pose';
import { smokeMesh } from '../world/kit-smoke';
import { BODY_SCALE } from './bodies';

const WARM = 0xffc878, VIOLET = 0xb070ff;
/** u: a lantern's glass above the ground and the smoked pane over it, the bench's instruments, and how far north of its marker it stands. */
const LANTERN_Y = 4.86, BENCH_Y = 2.5, BENCH_NORTH = 5;
const PANE = [0.54, 0.74, 0.54] as const;
export const COURT_LAMPS = 4;
/** s after the burst the nearest lamp dies, and between one lamp and the next. */
const LAMP_FIRST = 0.15, LAMP_NEXT = 0.28;
/** u from the bench: with no wizard this near, nothing but the dead lamps' covers is drawn or posed. */
const SEEN = 45;
/** s the burst's flash and ring last, and its sparks. u the ring reaches. */
const FLASH_S = 0.5, SPARK_S = 1.1, BURST_R = 6;
const SPARKS = 90;

/**
 * Who stands in the court: a model, where from the bench marker (u), its clip until the bench bursts and the one after, and
 * how far they step back at the burst.
 */
const PEOPLE: readonly { slug: string; move: string; after: string; dx: number; dy: number; back: number }[] = [
  // the teacher, reading her list beside the postings board (the board is 22 u west of the bench), her side to the camera
  { slug: 'master', move: 'read', after: 'read', dx: -16.4, dy: -4.2, back: 0 },
  // two graduates, one each side of the star in the floor (its middle is 11 u west of the bench and 3 south)
  { slug: 'graduate-1', move: 'watch', after: 'after', dx: -18.2, dy: 3.2, back: 1.8 },
  { slug: 'graduate-2', move: 'watch', after: 'after', dx: -3.4, dy: 3.2, back: 1.8 },
];
/** Half-life (s) of the blend from one of their moves into the next, and how fast they turn (per s). */
const BLEND = 0.1, TURN = 7;

/** A soft round spot, made once: the halo every glow here is. */
function halo(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

interface Extra { holder: THREE.Group; inst: Inst; face: number }

export class TeachView {
  private readonly group = tag(new THREE.Group(), 'effects');
  private readonly lamps: THREE.Sprite[] = [];
  /** Smoked glass over each lantern's lit panes, once it is out (the kit's lanterns share one lit material). */
  private readonly panes: THREE.Mesh[] = [];
  /** The panes stay in the scene when the party walks off, so a dead lamp never shows lit again. */
  private readonly covers = tag(new THREE.Group(), 'effects');
  /** The lamps' markers and the order they die in, nearest the bench first: fixed for a room. */
  private order: { def: World['def']; at: ({ x: number; y: number } | undefined)[]; rank: number[] } | null = null;
  private readonly core: THREE.Sprite;
  private readonly flash: THREE.Sprite;
  private readonly blades: THREE.Sprite[] = [];
  private readonly rings: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly wave: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly sparks: THREE.InstancedMesh;
  private readonly smoke = smokeMesh({ z: 0, r: 0.12, puffs: 12, life: 5, rise: 2.6, drift: 0.9, grow: 1, lit: '#b9b0aa', shade: '#4b4650' }, 1 / 0.6);
  private readonly light = new THREE.PointLight(VIOLET, 0, 18, 1.5);
  private readonly extras: (Extra | null)[] = PEOPLE.map(() => null);
  private peopleAt = 0;
  private readonly at = new THREE.Object3D();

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
    for (let i = 0; i < MAX_SEATS; i++) this.blades.push(glow(0xe8d8ff));
    this.core = glow(VIOLET);
    this.flash = glow(0x9a4cff);
    for (let k = 0; k < 3; k++) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.75 + 0.2 * k, 0.12, 6, 40), paint(0x8a3cff));
      this.rings.push(r);
      this.group.add(r);
    }
    this.wave = new THREE.Mesh(new THREE.RingGeometry(0.78, 1, 64).rotateX(-Math.PI / 2), paint(0x8a3cff));
    this.sparks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.11, 0.11), paint(0xa45cff), SPARKS);
    this.sparks.frustumCulled = false;
    this.group.add(this.wave, this.sparks, this.smoke);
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
    if (!w.seats.active.some((on, i) => on && Math.hypot(w.bodies.x[i]! - at.x, w.bodies.y[i]! - at.y) < SEEN)) { this.hide(false); return; }
    if (!this.group.parent) this.parent.add(this.group);
    if (!this.covers.parent) this.parent.add(this.covers);
    const phase = c.state[TS.phase], t = now / 1000;
    // s since the bench began to fail, and since it burst (negative: not yet)
    const dying = phase === LESSON_PHASE.dying ? c.state[TS.t] / T(1) : phase === LESSON_PHASE.dead ? 1e3 : -1;
    const since = dying < 0 ? -1 : dying - LESSON.burst;
    const chokes = dying >= 0 && since < 0, k = chokes ? dying / LESSON.burst : 0;
    const bench = ground(at.x, at.y - BENCH_NORTH).clone();
    bench.y += BENCH_Y;

    let lit = 0;
    for (let i = 0; i < MAX_SEATS; i++) {
      const has = !!(c.seat[i] & LESSON_SEAT.lit), s = this.blades[i];
      if (has) lit++;
      s.visible = has && since >= 0 && since < FLASH_S && !!w.seats.weapon[i];
      if (!s.visible) continue;
      // along the blade: in the right hand, ahead of the way they face, thin and tall so the body stays clear
      const a = w.bodies.face[i] * Math.PI * 2;
      s.position.copy(ground(w.bodies.x[i] + Math.cos(a + 0.7) * 0.9, w.bodies.y[i] + Math.sin(a + 0.7) * 0.9));
      s.position.y += 2.1;
      s.scale.set(0.45, 2.6, 1);
      s.material.opacity = 1 - since / FLASH_S;
    }

    // the instruments: faint while blades light, spinning up and brightening as it chokes, nothing once it has burst
    const awake = since < 0 && (lit > 0 || chokes);
    this.core.visible = awake;
    this.core.position.copy(bench);
    this.core.scale.setScalar(chokes ? 1.5 + 3 * k : 1.2 + 0.4 * lit);
    this.core.material.opacity = chokes ? 0.55 + 0.45 * k * Math.abs(Math.sin(t * (8 + 30 * k))) : 0.4 + 0.1 * Math.sin(t * 6);
    this.rings.forEach((r, n) => {
      r.visible = chokes;
      if (!chokes) return;
      r.position.copy(bench);
      const turn = dying * dying * (5 + 2 * n);
      r.rotation.set(turn * (n === 1 ? 0.3 : 1) + n, turn, n * 1.1);
      r.material.opacity = 0.3 + 0.7 * k;
    });
    this.light.position.copy(bench);
    this.light.intensity = since < 0 ? (chokes ? 40 * k : 0) : Math.max(0, 1 - since / FLASH_S) * 160;

    this.burst(bench, since);
    this.smoke.visible = since > 0.3;
    this.smoke.position.copy(bench);

    if (this.order?.def !== w.def) {
      const lamps = Array.from({ length: COURT_LAMPS }, (_, n) => markerOf(w.def, `start--court-lamp-${n}`));
      const far = (m: { x: number; y: number } | undefined) => (m ? Math.hypot(m.x - at.x, m.y - (at.y - BENCH_NORTH)) : 1e9);
      this.order = { def: w.def, at: lamps, rank: lamps.map((m) => lamps.filter((o) => far(o) < far(m)).length) };
    }
    const { rank } = this.order;
    this.order.at.forEach((m, n) => {
      const s = this.lamps[n], d = this.panes[n], left = m ? LAMP_FIRST + rank[n] * LAMP_NEXT - since : 0;
      const out = since >= 0 && left <= 0;
      // the next to go stutters first
      const stutter = since >= 0 && !out && left < 0.2 && Math.sin(t * 60) < 0;
      s.visible = !!m && !out && !stutter;
      d.visible = !!m && (out || stutter);
      if (!m) return;
      s.position.copy(ground(m.x, m.y)); s.position.y += LANTERN_Y;
      s.scale.setScalar(1.7);
      s.material.opacity = 0.85;
      d.position.copy(s.position);
    });

    this.people(w, at, t, since, ground);
  }

  /** The flash, the ring along the ground and the sparks, `since` s after the burst. */
  private burst(bench: THREE.Vector3, since: number): void {
    const flash = since >= 0 && since < FLASH_S, u = since / FLASH_S;
    this.flash.visible = this.wave.visible = flash;
    if (flash) {
      this.flash.position.copy(bench);
      this.flash.scale.setScalar(4 + 7 * u);
      this.flash.material.opacity = 1 - u * u;
      this.wave.position.copy(bench); this.wave.position.y -= BENCH_Y - 0.25;
      this.wave.scale.setScalar(1 + (BURST_R - 1) * u);
      this.wave.material.opacity = 0.9 * (1 - u);
    }
    const s = since / SPARK_S;
    this.sparks.visible = s >= 0 && s < 1;
    if (!this.sparks.visible) return;
    for (let i = 0; i < SPARKS; i++) {
      // spread by the golden angle, each with its own speed and lift
      const a = i * 2.39996, v = 3 + 4 * ((i * 0.618) % 1), up = 2 + 6 * ((i * 0.377) % 1);
      const x = Math.cos(a) * v * since, z = Math.sin(a) * v * since, y = Math.max(0.15 - BENCH_Y, up * since - 7 * since * since);
      this.at.position.set(bench.x + x, bench.y + y, bench.z + z);
      this.at.lookAt(bench);
      this.at.rotateY(Math.PI / 2);
      this.at.scale.setScalar(1 - s);
      this.at.updateMatrix();
      this.sparks.setMatrixAt(i, this.at.matrix);
    }
    this.sparks.instanceMatrix.needsUpdate = true;
  }

  /** The way from (x, y) to the nearest wizard there. */
  private nearest(w: World, x: number, y: number): number {
    let best = Infinity, face = 0;
    for (let i = 0; i < MAX_SEATS; i++) {
      if (!w.seats.active[i]) continue;
      const dx = w.bodies.x[i] - x, dy = w.bodies.y[i] - y, d = dx * dx + dy * dy;
      if (d < best) { best = d; face = Math.atan2(dy, dx); }
    }
    return face;
  }

  private people(w: World, at: { x: number; y: number }, t: number, since: number, ground: (x: number, y: number) => THREE.Vector3): void {
    const speaking = captionNow(w)?.key === 'postings', turn = 1 - Math.exp(-TURN * Math.min(0.1, Math.max(0, t - this.peopleAt)));
    this.peopleAt = t;
    PEOPLE.forEach((p, n) => {
      const m = model(p.slug);
      if (!m) return; // still loading
      let e = this.extras[n];
      if (!e) {
        const inst = instance(p.slug, m, litLook), holder = tag(new THREE.Group(), 'bodies');
        inst.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        holder.scale.setScalar(BODY_SCALE);
        holder.add(inst.root);
        this.group.add(holder);
        e = this.extras[n] = { holder, inst, face: NaN };
      }
      // away from the bench: a quick step at the burst, and they stay back
      const bx = p.dx, by = p.dy + BENCH_NORTH, away = Math.hypot(bx, by) || 1;
      const u = p.back && since > 0 ? Math.min(1, since / 0.6) : 0, step = p.back * u * (2 - u);
      const x = at.x + p.dx + (bx / away) * step, y = at.y + p.dy + (by / away) * step;
      e.holder.position.copy(ground(x, y));
      e.holder.updateMatrixWorld(true);
      // the graduates watch the bench; the teacher looks up from her list to speak, to the nearest wizard
      const face = p.back ? Math.atan2(-by, -bx) : speaking ? this.nearest(w, x, y) : Math.atan2(-by, -bx);
      e.face = Number.isNaN(e.face) ? face : e.face + Math.atan2(Math.sin(face - e.face), Math.cos(face - e.face)) * turn;
      const stepping = u > 0 && u < 1, move = stepping ? 'walk' : speaking && !p.back ? 'say' : since > 0 ? p.after : p.move;
      const clip = m.meta.clips[move], dur = clip?.duration ?? 1;
      let time = move === 'say' ? captionTime(w) : t + n * 0.7;   // she starts the gesture as she starts the line
      if (stepping) time = -dur * step / ((clip?.stride ?? 1) * BODY_SCALE);   // the walk run backwards, as far as the feet carry them
      pose(e.inst, m, { move, t: ((time % dur) + dur) % dur, face: e.face, flash: false, hl: BLEND, now: t }, `court ${p.slug}`);
    });
  }
}

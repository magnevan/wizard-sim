/**
 * The goblin tied at the main gate and the guard it hurt (sim captive.ts). They are bodies with their own models;
 * captiveBodyFx poses them: the goblin sits against the lamp post and throws itself at its rope as you pass, and the guard
 * sits tired on a barrel. CaptiveView adds what isn't a body, for as long as they are there:
 *   - the barrel
 *   - the rope: turns round the post, a short length from them to the goblin's back that goes taut as it throws itself
 *     forward, and a long one to the guard's hand that the throw pulls tight
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { captiveBody, captiveOf, captiveSpot, captiveStrain, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { kitModel, yOf, type KitData } from '../world/kit-render';
import type { BodyFx } from './fx/infusion';

/** Lengths (s) of the clips they sit in. */
const SIT_S = 9.9, REST_S = 11.3;
/** The barrel's size over the kit's, and how high (u) the guard is raised onto it. */
const BARREL = 0.72, SEAT_UP = 0.1;
/** The rope: its colour (pale, to show from the game's camera) and radius (u). */
const ROPE = 0xd8bd86, THICK = 0.055;
/** The post's radius where the rope goes round it, on its shaft over the foot, how high its turns are, and how far the hand's end hangs slack (u). */
const POST_R = 0.2, TURNS = [1.4, 1.51, 1.62], SLACK = 0.55;
/** How far behind the goblin's spine the rope meets its bonds (u). */
const BACK = 0.25;
/** The throw: how far forward it takes the goblin (u), its jerks there, and s when it is off its seat, at the rope's end, giving up and back down (as `strain` moves). */
const THROW = 0.75, JERK = 0.14, THROWN = [0.15, 0.55, 2.35, 2.95] as const;

export function captiveBodyFx(w: World, i: number, alpha = 0): BodyFx | null {
  const who = captiveOf(w, i);
  if (!who) return null;
  const now = (w.clock[0] + alpha) / 60, still: BodyFx = { lift: 0, lean: 0, away: [1, 0], flash: 0, props: [] };
  if (who === 'guard') return { ...still, lift: SEAT_UP, move: 'rest', t: now % REST_S };
  const at = captiveStrain(w);
  if (at >= 0) {
    const t = (at + alpha) / 60, f = w.bodies.face[i] * Math.PI * 2, out = ease((t - THROWN[0]) / (THROWN[1] - THROWN[0])) * (1 - ease((t - THROWN[2]) / (THROWN[3] - THROWN[2])));
    const d = out * (THROW - JERK * (0.5 + 0.5 * Math.sin(t * 17)));
    return { ...still, move: 'strain', t, off: [Math.cos(f) * d, Math.sin(f) * d] };
  }
  return { ...still, move: 'sit', t: now % SIT_S };
}
const ease = (u: number): number => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };

const RINGS = 14, SIDES = 6, UP = new THREE.Vector3(0, 1, 0);

/** A rope hanging between two points: one tube whose rings are placed again each frame. */
class Hang {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private p = new THREE.Vector3(); private side = new THREE.Vector3(); private up = new THREE.Vector3(); private along = new THREE.Vector3();

  constructor(mat: THREE.MeshStandardMaterial) {
    const geo = new THREE.BufferGeometry(), index: number[] = [], n = (RINGS + 1) * SIDES;
    for (let r = 0; r < RINGS; r++) for (let s = 0; s < SIDES; s++) {
      const a = r * SIDES + s, b = r * SIDES + ((s + 1) % SIDES);
      index.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setIndex(index);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.castShadow = true;
    geo.boundingSphere = new THREE.Sphere();
  }

  /** From a to b, its middle `sag` below the straight line but never under `floor`. */
  hang(a: THREE.Vector3, b: THREE.Vector3, sag: number, floor: number): void {
    const { p, side, up, along } = this, pos = this.mesh.geometry.attributes.position, nor = this.mesh.geometry.attributes.normal;
    for (let r = 0; r <= RINGS; r++) {
      const u = r / RINGS;
      p.lerpVectors(a, b, u); p.y = Math.max(floor + THICK, p.y - sag * 4 * u * (1 - u));
      along.subVectors(b, a); along.y -= sag * 4 * (1 - 2 * u); along.normalize();
      side.crossVectors(along, UP).normalize(); up.crossVectors(side, along);
      for (let s = 0; s < SIDES; s++) {
        const c = Math.cos((s / SIDES) * Math.PI * 2), d = Math.sin((s / SIDES) * Math.PI * 2), k = r * SIDES + s;
        const nx = side.x * c + up.x * d, ny = side.y * c + up.y * d, nz = side.z * c + up.z * d;
        nor.setXYZ(k, nx, ny, nz);
        pos.setXYZ(k, p.x + nx * THICK, p.y + ny * THICK, p.z + nz * THICK);
      }
    }
    const ball = this.mesh.geometry.boundingSphere!;
    ball.center.lerpVectors(a, b, 0.5); ball.radius = a.distanceTo(b) / 2 + sag + THICK;
    pos.needsUpdate = nor.needsUpdate = true;
  }
}

/** The kit's lamp post nearest the goblin: its foot, in the scene. */
function postBy(data: KitData, at: THREE.Vector3): THREE.Vector3 | null {
  let best: THREE.Vector3 | null = null, near = 2;
  for (const it of data.instances) {
    if (it.p !== 'dress.lamp') continue;
    const d = Math.hypot(it.x - at.x, it.y - at.z);
    if (d < near) { near = d; best = new THREE.Vector3(it.x, yOf(it.h), it.y); }
  }
  return best;
}

export class CaptiveView {
  private group = tag(new THREE.Group(), 'bodies');
  private mat = new THREE.MeshStandardMaterial({ color: ROPE, roughness: 1 });
  private tie = new Hang(this.mat);
  private line = new Hang(this.mat);
  private turns: THREE.Mesh;
  private barrel: THREE.Object3D | null = null;
  private post: { data: KitData; at: THREE.Vector3 | null } | null = null;
  /** The most the tie has been stretched: its length, so it is straight only then. */
  private reach = 0;

  constructor(private parent: THREE.Object3D) {
    this.group.name = 'captive';
    this.turns = new THREE.Mesh(mergeGeometries(TURNS.map((y, n) => new THREE.TorusGeometry(POST_R + THICK, THICK * 1.15, 6, 18).rotateX(Math.PI / 2 + (n - 1) * 0.09).translate(0, y, 0))), this.mat);
    this.turns.castShadow = true;
    this.group.add(this.turns, this.tie.mesh, this.line.mesh);
  }

  /** Out of the scene while they aren't there. */
  hide(): void { this.group.removeFromParent(); }

  /** Call once the bodies are posed. `bone` is where a bone of body i is in the scene, `ground` the scene position of the ground at a sim point. */
  sync(w: World, bone: (i: number, name: string) => THREE.Vector3 | null, ground: (x: number, y: number) => THREE.Vector3, data: KitData | undefined): void {
    if (!this.group.parent) this.parent.add(this.group);
    if (!this.barrel && (this.barrel = kitModel('barrel'))) {
      this.barrel.scale.multiplyScalar(BARREL);
      this.group.add(this.barrel);
    }
    this.barrel?.position.copy(ground(...captiveSpot(w.def, 'guard')));
    const at = ground(...captiveSpot(w.def, 'goblin'));
    if (data && data !== this.post?.data) this.post = { data, at: postBy(data, at) };
    const post = this.post?.at, back = bone(captiveBody(w, 'goblin'), 'Spine01'), hand = bone(captiveBody(w, 'guard'), 'RightHand');
    this.turns.visible = !!post;
    this.tie.mesh.visible = !!post && !!back;
    this.line.mesh.visible = !!post && !!hand;
    if (!post) return;
    this.turns.position.copy(post);
    const from = new THREE.Vector3(post.x, post.y + TURNS[1], post.z);
    let pull = 0;
    if (back) {
      const dx = back.x - post.x, dz = back.z - post.z, d = Math.hypot(dx, dz) || 1, to = back.clone();
      to.x -= (dx / d) * BACK; to.z -= (dz / d) * BACK;
      const a = from.clone(); a.x += (dx / d) * POST_R; a.z += (dz / d) * POST_R;
      const len = a.distanceTo(to);
      this.reach = Math.max(this.reach, len);
      const slack = Math.min(0.2, Math.sqrt(Math.max(0, (this.reach ** 2 - len ** 2) * 0.375)));
      pull = this.reach > 0.1 ? Math.max(0, 1 - slack / 0.2) : 0;
      this.tie.hang(a, to, slack, post.y);
    }
    if (hand) {
      const dx = hand.x - post.x, dz = hand.z - post.z, d = Math.hypot(dx, dz) || 1, a = from.clone();
      a.x += (dx / d) * POST_R; a.z += (dz / d) * POST_R;
      this.line.hang(a, hand, SLACK * (1 - 0.9 * pull), ground(...captiveSpot(w.def, 'guard')).y);
    }
  }
}

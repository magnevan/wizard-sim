/**
 * What a guard post that is held room by room (sim post.ts) tells whoever plays it: the way through each door and its sign, the arrow to the next
 * one when a room is lost, and the ring where the cellar hatch is about to open. The place itself is places/post.ts.
 * why: design/2027-01-01-a-guard-post-held-room-by-room
 */
import * as THREE from 'three';
import { DOOR, GUARD_POST, KIND, MAX_SEATS, PLACES, POST_DOORS, challengeNow, fallsBack, postNow, roomAt, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { GroundRings } from './ground-rings';
import { GroundArrow, chevron } from './ground-arrow';
import { opened } from './places/post-door';
import { plate } from './set-piece';

type Ground = (x: number, y: number) => THREE.Vector3;
/** u over the floor that a door's sign hangs. */
const OVER = 3.4;
/** u before a door that its first chevron lies, and between them. */
const AHEAD = 3, EACH = 0.85;
const GOLD = new THREE.Color('#ffd76a'), PALE = new THREE.Color('#d8c79f'), RED = new THREE.Color('#ff1030');

interface Marks { /** What points through a door on the floor before it, and the words over it. */ way: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[]; sign: THREE.Sprite }

export class PostView {
  private readonly group = tag(new THREE.Group(), 'effects');
  private readonly rings = new GroundRings(POST_DOORS + 1);
  private readonly marks: Marks[] = [];
  private made = '';
  /** From a wizard who is losing their room to the door behind it. */
  private readonly arrow: GroundArrow;

  constructor(private readonly parent: THREE.Object3D) { this.group.name = 'guard post'; this.arrow = new GroundArrow(parent); }

  private build(w: World, ground: Ground): void {
    const f = challengeNow(w)!.fight, [px, py] = PLACES[f.place];
    f.post!.doors.forEach(([x1, y1, , y2]) => {
      const way = [0, 1, 2].map((k) => {
        const g = ground(px + x1 - AHEAD + k * EACH, py + (y1 + y2) / 2), m = new THREE.Mesh(chevron().rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: PALE, transparent: true, depthWrite: false }));
        m.position.set(g.x, g.y + 0.06, g.z); m.scale.setScalar(1.15); m.renderOrder = 2; m.raycast = () => {}; this.group.add(m); return m;
      });
      const sign = plate('Way back: holds them off a while'), s = ground(px + x1, py + y1); sign.position.set(s.x, s.y + OVER, s.z); this.group.add(sign);
      this.marks.push({ way, sign });
    });
    this.group.add(this.rings.mesh);
  }

  private clear(): void {
    this.group.traverse((m) => { if (m instanceof THREE.Sprite) { m.material.map?.dispose(); m.material.dispose(); } else if (m instanceof THREE.Mesh && m !== this.rings.mesh) { if (m instanceof THREE.InstancedMesh) m.dispose(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
    this.group.clear(); this.marks.length = 0;
  }

  /** `now`: s of the world. `local`: does a seat play on this page, and `at`: where a body is drawn. `loadedAt`: of the land it stands on (kit-scene.ts), for it is laid on that ground and among those plants. */
  sync(w: World, now: number, ground: Ground, loadedAt: number, local: (seat: number) => boolean, at: (i: number) => readonly [number, number]): void {
    const fight = challengeNow(w);
    if (!fight?.fight.post) return this.hide();
    const made = `${fight.fight.id} ${loadedAt}`;
    if (this.made !== made) { this.clear(); this.build(w, ground); this.made = made; }
    if (!this.group.parent) this.parent.add(this.group);
    const p = w.post!, t = postNow(w)!;
    this.rings.begin();
    const falls = Array.from({ length: MAX_SEATS }, (_, s) => local(s) && fallsBack(w, s)), mid = (d: number): [number, number] => [(p.at[d * 6] + p.at[d * 6 + 2]) / 2, (p.at[d * 6 + 1] + p.at[d * 6 + 3]) / 2];
    // (the wizard's own arrows lead to where those on the floor begin, so that the two never lie on each other)
    const start = (d: number): [number, number] => { const [x, y] = mid(d); return [x - AHEAD, y]; };
    this.arrow.sync(now * 1000, (s) => (falls[s] && at(s)[0] < start(roomAt(w, w.bodies.x[s]))[0] ? start(roomAt(w, w.bodies.x[s])) : undefined), at, ground, false);
    this.marks.forEach((l, d) => {
      const shut = p.is[d] === DOOR.shut;
      let before = false, falling = false;
      for (let s = 0; s < MAX_SEATS; s++) if (w.bodies.kind[s] === KIND.wizard && w.seats.active[s] && local(s) && roomAt(w, at(s)[0]) === d) { before = true; falling ||= falls[s]; }
      l.sign.visible = shut && before && !opened(w, d, at);
      l.way.forEach((m, k) => { m.visible = shut; m.material.color.copy(falling ? GOLD : PALE); m.material.opacity = falling ? 0.45 + 0.5 * Math.max(0, Math.sin(now * 6.5 - k * 1.1)) : before ? 0.7 : 0.45; });
    });
    const shakes = t.rattles > 0 && !t.open;
    if (shakes) this.rings.add(ground(p.hatch[0], p.hatch[1]), 1.6, RED, 1, t.rattles / GUARD_POST.rattles, 0.55, 1, 0.14);
    this.rings.end();
  }

  hide(): void { if (!this.made) return; this.group.removeFromParent(); this.arrow.hide(); this.clear(); this.made = ''; }
}

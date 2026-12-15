import * as THREE from 'three';
import { optOn } from '../dev-options';

// Meshy exports are centred in a unit box with 0.95 units on the long axis.
const V = THREE.Vector3;
const up = new V(0, 1, 0);
const bowScale = 1.68;

// The force field's glass, carried: clear and faintly gold, its edges in the field's gold (docs/systems/spell-look.md, Shield).
const GOLD = 0xffb229;
function glass(tint = 0xfff2d0, opacity = 0.28) {
  return new THREE.MeshStandardMaterial({
    name: 'arm glass', color: tint, transparent: true, opacity, roughness: 0.05, metalness: 0.1,
    emissive: 0x3a2400, side: THREE.DoubleSide, depthWrite: false,
  });
}
function gold() {
  return new THREE.MeshStandardMaterial({ name: 'arm gold', color: GOLD, emissive: 0x8a4a00, metalness: 0.6, roughness: 0.3 });
}
/** A gold tube along points (in the guard's face plane, +Z out of it). */
function rail(points: THREE.Vector3[], r: number, mat: THREE.Material, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'catmullrom', 0.2);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, points.length * 8, r, 8, closed), mat);
}

/** Mirror (round shield-12, pick 3): a short curved arc of the barrier, bowed out from the wizard's side. */
function mirrorArc() {
  const g = new THREE.Group(), rim = gold();
  const R = 0.62, span = 1.5, h = 0.9;   // radius of its curve, the arc's angle, its height
  const pane = new THREE.Mesh(new THREE.CylinderGeometry(R, R, h, 32, 1, true, -span / 2, span), glass());
  pane.position.z = -R * Math.cos(span / 2) - 0.0;
  // the cylinder's arc faces +Z at theta 0 (Three.js puts theta 0 at +Z)
  g.add(pane);
  const edge = (y: number) => rail(Array.from({ length: 9 }, (_, k) => {
    const a = -span / 2 + (span * k) / 8;
    return new THREE.Vector3(R * Math.sin(a), y, R * Math.cos(a) + pane.position.z);
  }), 0.028, rim);
  g.add(edge(h / 2), edge(-h / 2));
  for (const s of [-1, 1]) {
    const a = (s * span) / 2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, h, 8), rim);
    post.position.set(R * Math.sin(a), 0, R * Math.cos(a) + pane.position.z);
    g.add(post);
  }
  return g;
}

/** Spark (shield-12 pick 2): two curved gold prongs facing each other; the bolts held between them are the face (guards.ts). */
function sparkProngs() {
  const g = new THREE.Group(), rim = gold();
  for (const s of [-1, 1]) {
    const pts = [[0.2, 0.42], [0.36, 0.26], [0.42, 0], [0.36, -0.26], [0.2, -0.42]].map(([x, y]) => new THREE.Vector3(s * x, y, 0));
    g.add(rail(pts, 0.035, rim));
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), glass(0xe8dcff, 0.6));
    shard.position.set(s * 0.44, 0, 0.02);
    g.add(shard);
  }
  return g;
}

/** Tide (shield-12 pick 4): a gold bar with a curtain of water hanging from it; the falling streaks and splashes are guards.ts's. */
function tideCurtain() {
  const g = new THREE.Group(), rim = gold();
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.86, 10), rim);
  bar.rotation.z = Math.PI / 2;
  bar.position.y = 0.42;
  g.add(bar);
  for (const s of [-1, 1]) {
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), rim);
    knob.position.set(s * 0.44, 0.42, 0);
    g.add(knob);
  }
  const sheet = new THREE.PlaneGeometry(0.78, 0.84, 12, 12);
  const p = sheet.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k), y = p.getY(k), down = (0.42 - y) / 0.84;
    p.setZ(k, 0.04 * Math.sin(x * 11) * down);
    p.setX(k, x * (1 + 0.12 * down));
  }
  sheet.computeVertexNormals();
  const water = new THREE.MeshStandardMaterial({ name: 'arm curtain', color: 0xffffff, transparent: true, opacity: 0.62, roughness: 0.08, side: THREE.DoubleSide, depthWrite: false });
  const curtain = new THREE.Mesh(sheet, water);
  curtain.name = 'tide_curtain';
  curtain.visible = !optOn('tideorbit');
  g.add(curtain);
  return g;
}

/** Prism (shield-12 pick 6): a hexagonal pane of clear glass in gold, a magenta glyph ring and its stored heart inside. */
function prismHex() {
  const g = new THREE.Group(), rim = gold();
  const pane = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.07, 6), glass(0xfff0fa, 0.3));
  pane.rotation.x = Math.PI / 2;
  pane.rotation.y = Math.PI / 6;
  g.add(pane);
  const edge = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.03, 8, 6), rim);
  g.add(edge);
  const magenta = new THREE.MeshStandardMaterial({ name: 'arm glyph', color: 0xff44ca, emissive: 0xa0106a, roughness: 0.3 });
  for (const z of [0.04, -0.04]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 6, 48), magenta);
    ring.position.z = z;
    g.add(ring);
    for (let k = 0; k < 4; k++) {
      const tick = new THREE.Mesh(new THREE.OctahedronGeometry(0.03), magenta);
      const a = (k * Math.PI) / 2;
      tick.position.set(0.27 * Math.cos(a), 0.27 * Math.sin(a), z);
      tick.scale.set(a % Math.PI ? 0.6 : 1.6, a % Math.PI ? 1.6 : 0.6, 0.5);
      g.add(tick);
    }
  }
  const heart = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 10), new THREE.MeshStandardMaterial({ color: 0xffd0f4, emissive: 0xff3cc8, emissiveIntensity: 1.4 }));
  heart.name = 'prism_heart';
  g.add(heart);
  return g;
}

// why: design/2026-12-15-guards-redo
function guards() {
  return { mirror: mirrorArc(), spark: sparkProngs(), tide: tideCurtain(), prism: prismHex() };
}

// why: code/2026-12-15-wizard-arms
/** Replace only the visible surfaces. The rig's axis, face and string markers drive pose and effects. */
export function installArms(body: THREE.Object3D, parts: THREE.Object3D) {
  const replaced: THREE.Object3D[] = [];
  function carrier(name: string) {
    const c = body.getObjectByName(name + '_carrier')!;
    for (const child of [...c.children]) if (!/(_axis|_face|bow_tip[+-]|bow_nock|bow_grip_point)$/.test(child.name)) c.remove(child);
    replaced.push(c);
    return c;
  }
  const mesh = (name: string) => parts.getObjectByName(name)! as THREE.Mesh;
  for (const [name, guard] of Object.entries({ ...guards(), ember: mesh('ember') })) {
    const c = carrier(name);
    const z = c.getObjectByName(name + '_carrier_face')!.position.clone().normalize();
    const y = new V(-1, 0, 0);
    const frame = new THREE.Group();
    frame.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z));
    if (name === 'ember') guard.scale.set(0.87, 0.87, 0.62);
    frame.add(guard);
    c.add(frame);
  }

  function weapon(name: string, names: string[], length: number, grip: number, horizontal = false) {
    const c = carrier(name);
    const frame = new THREE.Group();
    frame.quaternion.setFromUnitVectors(up, c.getObjectByName(name + '_carrier_axis')!.position.clone().normalize());
    frame.scale.setScalar(length / 0.95);
    for (const id of names) {
      const part = mesh(id);
      if (horizontal) part.rotation.z = -Math.PI / 2;
      part.position.y = -grip;
      frame.add(part);
    }
    c.add(frame);
    return frame;
  }
  weapon('sword', ['sword'], 1.34, -0.36).rotateY(Math.PI / 2);
  weapon('earthmaul', ['maul', 'maul_boulder'], 1.66, -0.25);
  weapon('frostspear', ['spear'], 2.18, -0.16, true);
  weapon('trident', ['trident', 'trident_prongs'], 2.18, -0.21, true);
  const whip = weapon('whip', ['whip-handle'], 0.57, 0.075, true);
  const socket = new THREE.Object3D();
  socket.name = 'lash_socket';
  socket.position.y = 0.39;
  whip.add(socket);
  const claw = weapon('focus', ['wand-claw'], 0.73, -0.24);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.234, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0xff29be, emissive: 0xb60867, roughness: 0.2 }));
  core.name = 'focus_orb';
  core.position.set(0, 0.61, -0.03);
  claw.add(core);

  // The grip faces +X. Each detached limb pivots around its cuff, taking its string marker with it.
  const bow = carrier('icebow');
  const grip = mesh('grip');
  grip.rotation.y = Math.PI;
  grip.position.x = -0.14 * bowScale;
  grip.scale.setScalar(bowScale);
  bow.add(grip);
  bow.scale.x *= 0.68;
  for (const sign of [1, -1]) {
    const limb = mesh(sign > 0 ? 'upper' : 'lower');
    limb.name = 'bow_limb_' + sign;
    const joint = new THREE.Group();
    joint.position.y = sign * 0.108 * bowScale;
    limb.rotation.y = Math.PI;
    limb.position.set(-0.14, -sign * 0.17, 0).multiplyScalar(bowScale);
    limb.scale.setScalar(bowScale);
    const tip = bow.getObjectByName(sign > 0 ? 'bow_tip+' : 'bow_tip-')!;
    tip.position.set(-0.35, sign * 0.237, 0).multiplyScalar(bowScale);
    joint.add(limb, tip);
    bow.add(joint);
  }
  bow.getObjectByName('bow_nock')!.position.x = -0.35 * bowScale;

  // Gold and orange on the props must keep their hues even on a different team's robe.
  for (const c of replaced) c.traverse(o => {
    if (o instanceof THREE.Mesh) o.material.userData.fixedPalette = true;
  });
}

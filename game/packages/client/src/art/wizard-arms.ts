import * as THREE from 'three';
import { GLASS_CUT, guardGlass } from '../view3d/fx/guard-glass';
import { COAT_ARCANE } from '../view3d/fx/coat-arcane';
import { inlaySpec } from './inlay';
import { guardWater } from '../view3d/fx/guard-water';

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

/** Spark (shield-12 pick 2): two curved gold prongs facing each other; the bolts held between them are the face (guards.ts). */
function sparkProngs() {
  const g = new THREE.Group(), rim = gold();
  for (const s of [-1, 1]) {
    const pts = [[0.2, 0.42], [0.36, 0.26], [0.42, 0], [0.36, -0.26], [0.2, -0.42]].map(([x, y]) => new THREE.Vector3(s * x, y, 0));
    const prong = rail(pts, 0.035, rim);
    prong.name = 'spark_prong';
    g.add(prong);
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), glass(0xe8dcff, 0.6));
    shard.position.set(s * 0.44, 0, 0.02);
    g.add(shard);
  }
  return g;
}

/** The barrier's scale on a guard: one unit of the guard is GLASS_K units of the barrier's glass. */
const GLASS_K = 3;

/** Mirror (round shield-12, pick 3): a short arc of the barrier itself, bowed out round the wizard's side. */
function mirrorArc() {
  const R = 0.62, span = 1.5, h = 1;   // its curve's radius, the arc's angle, its height (the crest at 0.85)
  const geo = new THREE.CylinderGeometry(R, R, h, 32, 8, true, -span / 2, span);
  geo.translate(0, 0, -R * Math.cos(span / 2));
  const pane = new THREE.Mesh(geo, guardGlass([R * span * GLASS_K, h * GLASS_K]));
  pane.name = 'mirror_glass';
  return pane;
}

/**
 * Tide (round shield-16): a firefighter's fog nozzle in gold, its barrel pointing out of the guard's face, the bumper ring
 * at its mouth; the fog cone (guard-water.ts) opens from the mouth.
 */
function tideNozzle() {
  const g = new THREE.Group(), rim = gold();
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 0.24, 14), rim);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.z = -0.04;
  barrel.name = 'tide_nozzle';
  g.add(barrel);
  const bumper = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.026, 8, 20), rim);
  bumper.position.z = 0.08;
  g.add(bumper);
  const fog = guardWater();
  fog.position.z = 0.09;
  fog.name = 'tide_fog';
  g.add(fog);
  return g;
}

// The Prism's glass at a larger scale than the others', so whole ward marks of the Arcane coat fit in the small hexagon.
const PRISM_K = 5;
/**
 * Prism (shield-12, pick 6): a thick hexagonal slab of the barrier's glass under a strong Arcane coat, the wards etched
 * in both faces, its bevelled sides the glass's lit lip.
 */
function prismHex() {
  const R = 0.42, D = 0.1, bevel = 0.025;
  const shape = new THREE.Shape();
  for (let k = 0; k <= 6; k++) {
    const a = (k * Math.PI) / 3;
    if (k) shape.lineTo(R * Math.cos(a), R * Math.sin(a));
    else shape.moveTo(R, 0);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: D, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 1 });
  geo.translate(0, 0, -D / 2);
  // the faces' uv across the hexagon's span (the glass's hex cut is centred in it); the sides keep the extruder's
  const caps = geo.groups[0],
    pos = geo.attributes.position,
    uv = geo.attributes.uv,
    span = R + bevel;
  for (let n = caps.start; n < caps.start + caps.count; n++) {
    const v = geo.index ? geo.index.getX(n) : n;
    uv.setXY(v, (pos.getX(v) + span) / (2 * span), (pos.getY(v) + span) / (2 * span));
  }
  const face = guardGlass([2 * span * PRISM_K, 2 * span * PRISM_K], COAT_ARCANE.id, 99, GLASS_CUT.hex, 1.8, inlaySpec(['prism']));
  const side = guardGlass([PRISM_K, PRISM_K], COAT_ARCANE.id, 99, GLASS_CUT.edge, 1.8, inlaySpec(['prism']));
  // one material a mesh (the body's dresser, model-pose.ts instance, takes one): the faces and the sides apart
  const [caps2, sides] = geo.groups,
    g = new THREE.Group();
  for (const [range, mat, name] of [[caps2, face, 'prism_glass'], [sides, side, 'prism_side']] as const) {
    const part = geo.clone();
    part.clearGroups();
    part.setDrawRange(range.start, range.count);
    const mesh = new THREE.Mesh(part, mat);
    mesh.name = name;
    g.add(mesh);
  }
  geo.dispose();
  return g;
}

// why: design/2026-12-15-guards-redo
function guards() {
  return { mirror: mirrorArc(), spark: sparkProngs(), tide: tideNozzle(), prism: prismHex() };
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

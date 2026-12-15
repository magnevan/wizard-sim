import * as THREE from 'three';

// Meshy exports are centred in a unit box with 0.95 units on the long axis.
const V = THREE.Vector3;
const up = new V(0, 1, 0);
const bowScale = 1.68;

function disc(radius: number, depth: number, colour: number) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 20), new THREE.MeshStandardMaterial({ color: colour }));
  mesh.geometry.scale(1, 1, depth / radius);
  return mesh;
}

function guards() {
  const mirror = disc(0.37, 0.082, 0xffc841);
  mirror.material.metalness = 0.88;
  mirror.material.roughness = 0.24;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.028, 10, 64), mirror.material.clone());
  rim.material.roughness = 0.42;
  mirror.add(rim);

  const spark = new THREE.Group();
  const violet = new THREE.MeshStandardMaterial({ color: 0x9424ef, emissive: 0x380675 });
  spark.add(new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.043, 6, 40), violet));
  const barb = new THREE.ConeGeometry(0.072, 0.19, 4);
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5;
    const tooth = new THREE.Mesh(barb, violet);
    tooth.position.set(0.365 * Math.cos(a), 0.365 * Math.sin(a), 0);
    tooth.rotation.z = a - 0.68;
    spark.add(tooth);
  }

  const tide = disc(0.41, 0.105, 0x1399ec);
  tide.material.name = 'arm water';
  tide.material.roughness = 0.18;
  const crystal = new THREE.CylinderGeometry(0.24, 0.39, 0.12, 6, 1, true).toNonIndexed();
  crystal.computeVertexNormals();
  crystal.rotateX(Math.PI / 2);
  crystal.translate(0, 0, 0.06);
  // A raised table and six bevels on each side.
  const prism = new THREE.Group();
  const pink = new THREE.MeshStandardMaterial({ name: 'arm magenta', color: 0xff44ca, roughness: 0.14 });
  const table = new THREE.ConeGeometry(0.24, 0.065, 6, 1, true).toNonIndexed();
  table.computeVertexNormals();
  table.rotateX(Math.PI / 2);
  table.translate(0, 0, 0.1525);
  for (const angle of [0, Math.PI]) {
    const half = new THREE.Mesh(crystal, pink);
    half.rotation.y = angle;
    const cap = new THREE.Mesh(table, pink);
    half.add(cap);
    prism.add(half);
  }
  return { mirror, spark, tide, prism };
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

/**
 * The fires people have lit in the wilds (the room's markers `fire` and `fire-0` on): logs leaning together where the scene
 * has one (`live`: it leaves the drawing to this), and the flames, smoke and glow the burning yard uses. Only the one nearest the picture's middle is drawn: they lie
 * further apart than a screen. The sim knows only which of them Water has put out (doused): those smoke on.
 */
import * as THREE from 'three';
import { cook, doused, fireOut, markerOf, nightFire, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { moodLitAll } from '../world/mood';
import { smokeMesh, tintSmoke } from '../world/kit-smoke';
import { groundSheet, layOver } from './ground-sheet';
import { BodyBurn } from './fx/body-burn';
import { MAX } from './fx/statuses';

/** Its tongues of flame: u along x, u up, u toward the camera, height, radius. A tall one in the middle, and a low one licking up each log. */
const TONGUES = [[0, 0.1, 0, 1.4, 0.46], [0.4, 0.08, 0.2, 0.66, 0.3], [-0.26, 0.08, 0.34, 0.56, 0.3], [-0.42, 0.1, -0.1, 0.9, 0.31], [0.08, 0.1, -0.36, 1, 0.32], [0.34, 0.1, -0.24, 0.84, 0.3]] as const;
/** The logs leaning together in it: how many, u from the middle that each stands on the ground, u up that they meet, length and thickness. */
const LOGS = { n: 6, foot: 0.98, meet: 0.62, long: 1.35, thick: 0.14 };
/** How far from the picture's middle a fire is still drawn (u). */
const SEEN = 60;
const vec4s = (): THREE.Vector4[] => Array.from({ length: MAX }, () => new THREE.Vector4());

/** A picture `w` by `h` px, drawn by `draw`. */
function painted(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, colour = true): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** 0 to 1, the same for the same n. */
const chance = (n: number): number => { const k = Math.sin(n * 127.1 + 31.7) * 43758.5; return k - Math.floor(k); };

/** Logs leaning together over a bed of coals: bark where they stand on the ground, charred and split with glowing cracks where they meet. */
function pyre(): { group: THREE.Group; mats: THREE.MeshStandardMaterial[]; spread: THREE.Mesh } {
  const g = new THREE.Group();
  const bark = painted(64, 128, (c) => {
    // (the top of the picture is the end in the fire)
    const f = c.createLinearGradient(0, 0, 0, 128); f.addColorStop(0, '#0d0b0c'); f.addColorStop(0.62, '#1c1615'); f.addColorStop(0.82, '#5a3c28'); f.addColorStop(1, '#8a6040'); c.fillStyle = f; c.fillRect(0, 0, 64, 128);
    for (let n = 0; n < 46; n++) { c.fillStyle = n % 3 ? 'rgba(10,6,5,0.35)' : 'rgba(190,150,110,0.16)'; c.fillRect(chance(n) * 64, chance(n + 60) * 128, 1.5, 12 + 26 * chance(n + 90)); }
  });
  const cracks = painted(64, 128, (c) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, 64, 128); c.lineCap = 'round';
    for (let n = 0; n < 34; n++) {
      const x = chance(n + 7) * 64, y = 6 + 96 * chance(n + 21) ** 1.2, hot = 1 - y / 112;
      c.strokeStyle = `rgba(255,${Math.round(60 + 55 * hot)},${Math.round(12 * hot)},${0.35 + 0.65 * hot})`; c.lineWidth = 1 + 2.4 * hot * chance(n + 3);
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + 5 * (chance(n + 40) - 0.5), y + 7); c.lineTo(x + 9 * (chance(n + 50) - 0.5), y + 9 + 9 * chance(n + 80)); c.stroke();
    }
  });
  const embers = painted(128, 128, (c) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, 128, 128);
    for (let n = 0; n < 150; n++) {
      const a = chance(n) * 6.283, d = 60 * Math.sqrt(chance(n + 200)), hot = 1 - d / 64, q = 3 + 5 * chance(n + 300);
      c.fillStyle = `rgba(255,${Math.round(60 + 110 * hot * chance(n + 400))},10,${(0.15 + 0.85 * hot) * chance(n + 500)})`; c.fillRect(64 + Math.cos(a) * d - q / 2, 64 + Math.sin(a) * d - q / 2, q, q * 0.8);
    }
  });
  const log = new THREE.MeshStandardMaterial({ map: bark, emissiveMap: cracks, emissive: 0xffffff, roughness: 1 }), bed = new THREE.MeshStandardMaterial({ color: 0x1b1716, emissiveMap: embers, emissive: 0xffffff, roughness: 1 });
  for (let n = 0; n < LOGS.n; n++) {
    const a = ((n + 0.3 * chance(n + 5)) / LOGS.n) * 2 * Math.PI + 0.35, long = LOGS.long * (0.92 + 0.2 * chance(n + 9)), thick = LOGS.thick * (0.85 + 0.4 * chance(n + 13)), lean = Math.asin(Math.min(0.9, (LOGS.meet - 0.1) / long));
    const geo = new THREE.CylinderGeometry(thick * 0.8, thick, long, 9).translate(0, long / 2, 0), uv = geo.getAttribute('uv'), up = geo.getAttribute('normal');
    for (let k = 0; k < uv.count; k++) if (Math.abs(up.getY(k)) > 0.9) uv.setXY(k, 0.5, up.getY(k) > 0 ? 0.995 : 0.02); // (its sawn ends in one colour: black in the fire, bark's at the foot)
    const o = new THREE.Mesh(geo, log), stand = new THREE.Group();
    // (its foot on the ground, its head in toward the middle)
    o.rotation.z = Math.PI / 2 - lean; stand.add(o); stand.rotation.y = -a; o.position.set(LOGS.foot, thick * 0.7, 0);
    o.castShadow = o.receiveShadow = true; o.raycast = () => {};
    g.add(stand);
  }
  const heap = new THREE.Mesh(new THREE.CircleGeometry(0.86, 28).rotateX(-Math.PI / 2), bed), at = heap.geometry.getAttribute('position');
  heap.position.y = 0.16; heap.raycast = () => {}; heap.receiveShadow = true;
  for (let n = 1; n < at.count; n++) at.setY(n, -0.14);
  heap.geometry.computeVertexNormals();
  g.add(heap);
  // ash raked out round it, with cinders and burnt ends of wood, thinning into the grass
  const strewn = painted(256, 256, (c) => {
    const under = c.createRadialGradient(128, 128, 20, 128, 128, 112);
    under.addColorStop(0, 'rgba(26,24,24,0.9)'); under.addColorStop(0.5, 'rgba(44,41,41,0.72)'); under.addColorStop(1, 'rgba(60,56,54,0)');
    c.fillStyle = under; c.fillRect(0, 0, 256, 256);
    for (let n = 0; n < 420; n++) {
      const a = chance(n) * 6.283, d = 112 * chance(n + 700) ** 0.75, q = (1 - d / 125) * (7 + 15 * chance(n + 300)), v = Math.round(66 + 78 * chance(n + 400));
      c.fillStyle = `rgba(${v},${v - 3},${v - 5},${0.75 * (1 - (d / 118) ** 2)})`; c.beginPath(); c.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, q, q * (0.5 + 0.5 * chance(n + 500)), a, 0, 6.283); c.fill();
    }
    for (let n = 0; n < 90; n++) {
      const a = chance(n + 11) * 6.283, d = 34 + 84 * chance(n + 71), q = 1.6 + 3.4 * chance(n + 31), v = Math.round(14 + 26 * chance(n + 41));
      c.fillStyle = `rgb(${v + 3},${v},${v})`; c.save(); c.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); c.rotate(chance(n + 51) * 3.14); c.fillRect(-q * (n % 5 ? 0.6 : 2.2), -q / 2, q * (n % 5 ? 1.2 : 4.4), q); c.restore();
    }
  });
  strewn.wrapS = THREE.ClampToEdgeWrapping;
  const spread = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6, 10, 10).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: strewn, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  spread.position.y = 0.03; spread.receiveShadow = true; spread.raycast = () => {};
  g.add(spread);
  moodLitAll(g);
  return { group: g, mats: [log, bed], spread };
}

/** u across its light on the ground. */
const GLOW = 9;

export class CampfireView {
  private group = tag(new THREE.Group(), 'props');
  private gas = { uP: { value: vec4s() }, uS: { value: vec4s() }, uS2: { value: vec4s() }, uClock: { value: 0 } };
  private burn = new BodyBurn(MAX, this.gas);
  private smoke = smokeMesh({ z: 0, r: 0.4, puffs: 10, life: 5, rise: 5.5, drift: 2.2, grow: 2.6 }, 1, 23);
  private glow: THREE.Mesh<THREE.PlaneGeometry>;
  private wood = pyre();

  constructor(parent: THREE.Object3D, fx: THREE.Object3D) {
    // its light on the ground: no lamp, which would build every shader again
    const light = painted(128, 128, (g) => {
      const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (let k = 0; k <= 8; k++) r.addColorStop(k / 8, `rgba(255,${Math.round(140 - 6 * k)},${Math.round(46 - 3 * k)},${(1 - k / 8) ** 2.4})`); // (thin at its edge, or it ends in a ring)
      g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    }, false);
    this.glow = new THREE.Mesh(groundSheet(GLOW), new THREE.MeshBasicMaterial({ map: light, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 }));
    tintSmoke(this.smoke, new THREE.Color('#b9b0a6'), new THREE.Color('#6a6166'), 0.2);
    this.glow.position.y = 0.02; this.smoke.position.y = 1.6;
    this.group.add(this.glow, this.smoke, this.wood.group);
    this.group.visible = false;
    parent.add(this.group);
    fx.add(this.burn.mesh);
  }

  hide(): void { this.group.visible = false; this.burn.count = 0; }

  sync(w: World, t: number, ground: (x: number, y: number) => THREE.Vector3, mid: THREE.Vector3): void {
    let m: { x: number; y: number } | null = null, at = mid, near = SEEN, out = false;
    const camp = nightFire(w); // (a night camp's)
    for (let n = -2; ; n++) {
      const f = n < -1 ? camp : markerOf(w.def, n < 0 ? 'fire' : `fire-${n}`);
      if (!f && n >= 0) break;
      if (!f) continue;
      const p = ground(f.x, f.y), far = p.distanceTo(mid);
      if (far < near) { near = far; m = f; at = p.clone(); out = n > -2 && doused(w, n); }
    }
    if (!m) { this.hide(); return; }
    this.group.visible = true;
    if (!this.group.position.equals(at)) { // the ash lies on the ground as it rises and falls there
      const lie = this.wood.spread.geometry.getAttribute('position');
      for (let n = 0; n < lie.count; n++) { const up = ground(m.x + lie.getX(n), m.y + lie.getZ(n)).y - at.y; lie.setY(n, Math.abs(up) < 0.5 ? up : 0); }   // (over a drop or the land's edge it stays level)
      lie.needsUpdate = true;
    }
    this.group.position.copy(at);
    // (a night camp's has burnt out by morning: night-camp.ts lays its ash)
    const ash = m === camp && fireOut(w);
    for (const o of this.group.children) o.visible = !ash;
    if (ash) { this.burn.count = 0; return; }
    this.gas.uClock.value = t;
    // (kept low under a pot)
    const fire = m, low = m === camp && cook(w) >= 0 ? 0.55 : 1;
    TONGUES.forEach(([dx, dy, dz, high, r], n) => {
      // (the effects are drawn in sim u; the world's scene is set off from it by `ground`)
      this.gas.uP.value[n].set(fire.x + dx, at.y + dy * low, fire.y + dz, high * low); this.gas.uS.value[n].set(1, 0, 0, 0); this.gas.uS2.value[n].set(0, r, n * 2.7, 0);
    });
    const wide = 1 + 0.04 * Math.sin(t * 11);
    this.glow.scale.set(wide, 1, wide); layOver(this.glow.geometry, at);
    this.glow.visible = !out;
    const [log, bed] = this.wood.mats;
    log.emissiveIntensity = out ? 0 : 1.5 + 0.35 * Math.sin(t * 5.3) + 0.2 * Math.sin(t * 13.1); bed.emissiveIntensity = out ? 0 : 1.9 + 0.4 * Math.sin(t * 3.7 + 1);
    this.burn.count = out ? 0 : TONGUES.length;
  }
}

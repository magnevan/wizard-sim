/**
 * The old soldier's coat (yard-fire.ts), beaten at the fire: a sheet of cloth held by its shoulders in both fists, or bunched by
 * its collar in the left one alone. Its line is drawn, not simulated: which way the cloth leaves his fists is keyed to his `beat`
 * clip (tools/sprites-3d/coat_moves.py), and the rest of it follows a moment late, so it cracks like a whip and lies out over
 * the straw. why: code/2026-12-23-the-coat-is-drawn
 */
import * as THREE from 'three';

/** Points across and down, its length, and its width at the shoulders and at the hem (u). */
const ACROSS = 21, DOWN = 15, LONG = 1.9, WIDE = [0.95, 1.75] as const;
/** The `beat` clip's length, s. */
export const BEAT_S = 1.25;
/** Which way the cloth leaves his fists, at s into `beat`: degrees, 0 straight ahead of him, 90 up, 180 behind; and how much further its hem has turned. */
const WAY: readonly (readonly [number, number, number])[] = [[0, 165, 85], [0.3, 172, 90], [0.44, 150, 60], [0.62, 12, -30], [0.8, -4, -12], [0.95, 35, -75], [1.1, 110, -60], [BEAT_S, 165, 85]];
/** s the hem is behind the fists. */
const LATE = 0.13;
/** One hand: how much of its length hangs (it is held doubled), how thick the bundle is there and at the hem (u), how deep its folds are, u it is held clear of his leg, and s to change between one hand and both. */
const DOUBLED = 0.5, BUNCH = [0.07, 0.24] as const, FOLD = 0.28, CLEAR = 0.16, REGRIP = 0.3;

/** A thing it lies on: an upright drum at (x, z), with its top at `top` (scene u). */
export interface Under { x: number; z: number; r: number; top: number }

const RAD = Math.PI / 180;
/** The way the cloth goes, u of its length from the fists, at s into `beat` (radians). */
function wayAt(s: number, u: number): number {
  const t = (((s - LATE * u) % BEAT_S) + BEAT_S) % BEAT_S, k = Math.max(1, WAY.findIndex((w) => t <= w[0])), a = WAY[k - 1], b = WAY[k], e = (t - a[0]) / (b[0] - a[0]), q = e * e * (3 - 2 * e);
  return (a[1] + (b[1] - a[1]) * q + (a[2] + (b[2] - a[2]) * q) * u) * RAD;
}

export class Coat {
  readonly mesh: THREE.Mesh;
  private at = new Float32Array(ACROSS * DOWN * 3);
  private t = NaN;
  private both = 1;
  /** The last moment of a blow and the way it went, held while he lets go with one hand. */
  private beat = 0;
  private way = new THREE.Vector3(1, 0, 0);

  constructor() {
    const g = new THREE.PlaneGeometry(1, 1, ACROSS - 1, DOWN - 1);
    g.setAttribute('position', new THREE.BufferAttribute(this.at, 3).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: wool(), roughness: 1, side: THREE.DoubleSide }));
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.visible = false;
  }

  hide(): void { this.mesh.visible = false; this.t = NaN; }

  /** At time t (s): in both fists and `beat` s into the blow, or (null) in the left alone. `ahead` is the level way he faces, `floor` its height; all in scene u. */
  sync(t: number, left: THREE.Vector3, right: THREE.Vector3, beat: number | null, ahead: THREE.Vector3, floor: number, under: Under): void {
    const gap = t - this.t, to = beat === null ? 0 : 1;
    this.both = gap >= 0 && gap < 0.5 ? Math.min(1, Math.max(0, this.both + (to ? gap : -gap) / REGRIP)) : to;
    this.t = t;
    const k = this.both * this.both * (3 - 2 * this.both), high = LONG / (DOWN - 1), p = new THREE.Vector3(), q = new THREE.Vector3();
    if (beat !== null || !this.both) { this.beat = beat ?? 0; this.way.copy(ahead); }
    ahead = this.way;
    const side = new THREE.Vector3(-ahead.z, 0, ahead.x);
    // the line down its middle, from between the fists; and the one that hangs from the left hand
    const line = left.clone().add(right).multiplyScalar(0.5), hang = left.clone(), s = this.beat;
    for (let r = 0; r < DOWN; r++) {
      const u = r / (DOWN - 1), w = wayAt(s, u), sway = Math.sin(t * 2.2 - u * 1.5) * 0.05;
      if (r) {
        line.addScaledVector(ahead, high * Math.cos(w)); line.y += high * Math.sin(w);
        if (Math.hypot(line.x - under.x, line.z - under.z) < under.r) line.y = Math.max(line.y, under.top + 0.06);
        line.y = Math.max(line.y, floor + 0.05);
        const drop = high * DOUBLED;
        if (hang.y - drop > floor + 0.05) { hang.y -= drop; hang.addScaledVector(ahead, drop * (sway - 0.06)); } else hang.addScaledVector(ahead, -drop);
      }
      const wide = WIDE[0] + (WIDE[1] - WIDE[0]) * u, narrow = BUNCH[0] + (BUNCH[1] - BUNCH[0]) * Math.sqrt(u);
      for (let c = 0; c < ACROSS; c++) {
        const v = c / (ACROSS - 1) - 0.5, wave = 0.1 * u * Math.sin(v * 9 + t * 7 - u * 5) + 0.05 * Math.cos(v * 12) * (0.4 + u);
        // (the wave stands off the cloth: across its line)
        p.copy(line).addScaledVector(side, v * wide).addScaledVector(ahead, -Math.sin(w) * wave); p.y += Math.cos(w) * wave;
        if (Math.hypot(p.x - under.x, p.z - under.z) < under.r) p.y = Math.max(p.y, under.top + 0.04);
        if (r === 0) p.y -= 0.08 * (1 - 4 * v * v);
        const round = v * Math.PI * 2, thick = narrow * (1 + FOLD * Math.sin(round * 5));   // gathered all round the hand
        q.copy(hang).addScaledVector(side, Math.sin(round) * thick - CLEAR * Math.min(1, u * 3)).addScaledVector(ahead, Math.cos(round) * thick);
        q.lerp(p, k).toArray(this.at, (r * ACROSS + c) * 3);
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
    this.mesh.visible = true;
  }
}

/** Brown wool: darker along its seams and folds, a lighter lining at the collar, its hem scorched. */
function wool(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 128; c.height = 192;
  const g = c.getContext('2d')!, line = (x: number, y: number, x2: number, y2: number): void => { g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); };
  g.fillStyle = '#6a4027'; g.fillRect(0, 0, 128, 192);
  g.fillStyle = '#8a6240'; g.fillRect(0, 0, 128, 14);
  g.strokeStyle = '#482817'; g.lineWidth = 3;
  line(0, 15, 128, 15); line(64, 15, 64, 192); line(26, 15, 18, 192); line(102, 15, 110, 192);
  g.strokeStyle = '#7d5233'; g.lineWidth = 2;
  line(67, 18, 67, 192); line(29, 18, 21, 192); line(105, 18, 113, 192);
  const burnt = g.createLinearGradient(0, 150, 0, 192); burnt.addColorStop(0, 'rgba(24,14,10,0)'); burnt.addColorStop(1, 'rgba(24,14,10,0.9)');
  g.fillStyle = burnt; g.fillRect(0, 150, 128, 42);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

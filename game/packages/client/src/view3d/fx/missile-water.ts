/**
 * The Mud ball (Earth's missile carrying Water): a heavy ball of silty water, not a rock that is wet. Earth gives the
 * shape (a heavy ball the sim's rock's size, flying dead straight and fast); Water gives all of the material
 * (spell-look.md ## Water): a translucent teal body with brown-gold silt swirling in it, a white foamy front, pale aqua at
 * its rim, almost no light. Spec and rounds: docs/reference/spell-critiques/2026-12-03-mud-ball.md.
 *
 * - **Flight:** the ball wobbling as liquid does, its front foaming, a tail of water drawn out behind it that tapers,
 *   drips falling out of it and specks of silt.
 * - **Charge:** a ball of water gathering and wobbling at the staff, drops drawn in to it (ChargeRec).
 * - **Impact:** a heavy directional slosh (Water's splash pushes, sim effects.ts splash): the water thrown ON the way the
 *   ball flew, arcing down and slapping onto the floor out to the sim's outer ring (MissileRec.rings, drawn as ONE splash,
 *   its reach the outer ring's), then a wet patch over that ground: a live film for a moment, then dull dark damp with
 *   silt streaks, drying from its edge (never a live hazard). Knob `rings` draws the sim's zones for checking.
 *
 * By `mode` (the structure, knob `3d.missile.water.mode`):
 * 0. one liquid surface: the ball, its tail and the slosh are ray-marched blobs melted together (a signed distance
 *    field), so drops pinch off the tail and the slosh is one body of water spreading and flattening onto the floor;
 * 1. a wobbling ball mesh and particles: the tail is streamers, beads and foam shed off the ball, the slosh a fan of
 *    hundreds of streaks and beads thrown on;
 * 2. a wobbling ball mesh and sheets: the tail a continuous tapering sheet of water (as the Water spray's), the slosh a
 *    fan-shaped sheet whose strands fly on and fall to the floor, torn into beads at its lip;
 * 3. mode 0's liquid ball and tail; the slosh a thin, low liquid sheet smeared on along the line, its front
 *    mode 1's streamers and droplets flung on over it (no foam puffs);
 * 4. mode 0's liquid ball and tail; the landing one travelling crest (a sheet: a thin film back to the break, a
 *    shoulder, a lip curling forward and over the target, one side first), as wide as the outer ring where it is, running
 *    on as the wet patch's front does and collapsing into a film; streamers and a few unequal drops torn off its lip;
 * 5. a water balloon: a solid ball mesh (a murky teal body, a pale rim, a dark outline, so it reads on the sand) with a
 *    tail of drips; on the hit its skin bursts in a flash of foam and the water is flung out at once (petals of sheet,
 *    streamers, blobs of uneven sizes), radial but farther on along the flight, splattering onto the floor;
 * 6. (the default) mode 5's balloon and its one-frame burst, then the Water nova's own splash (water.ts
 *    drawWaterSplash: the foam wall, its beads, the bluish wet floor) as one splash to the outer ring, its centre sliding
 *    on along the flight and its wall taller and beads farther toward the way the ball flew; no drop meshes;
 * 7. mode 5's balloon and burst, then a splash sheet drawn on the floor by a shader (a signed distance field: a film, a
 *    raised rim, fingers tearing into droplets that skid to a stop, lit from the thickness's normals);
 * 8. mode 5's balloon and burst, then the Water spray's sheet (water-sheet.ts) on a radial head, released at once.
 *
 * Everything is a pure function of (td, the records): rollback and frozen frames draw the same.
 */
import * as THREE from 'three';
import { type HeightAt } from './decal';
import type { SpellLights } from './lights';
import type { ChargeRec, MissileLook, MissileRec } from './missile-look';
import { hash, type V3 } from './lightning';
import { add, smooth } from './missile-core';
import { ringsOf } from './missile-fire';
import { ballMesh, farR, G, K, LiquidVol, NC, NR, P, Pieces, RadialSheet, Sheets, SplashSheet, Wet } from './mud-parts';
import { Slot as WaterSlot, drawWaterSplash, waterSplashFront } from './water';

// ---- the ball, drawn --------------------------------------------------------------------------------------------------

/** A ball's frame and timing at one moment. */
interface Ball {
  r: MissileRec; n: number; R: number; sp: number; dir: V3; side: V3;
  /** The splash's rings (outer radii, u): the impact on the end; the reduced and the outer centred 0.3 of their own on. */
  rg: [number, number, number];
  /** s since it left; s it flew (to the end, or now); s since it ended (-1 in flight). */
  tau: number; fl: number; imp: number;
  head: V3; tail: number; floor: number;
}

const MAX_BALLS = 48, MAX_VOL = 8, MAX_WET = 8;

export class MudBall implements MissileLook {
  readonly group = new THREE.Group();
  readonly linger = 3.4;
  private B = new Pieces();
  private S = new Sheets();
  private vols: LiquidVol[] = [];
  private wets: Wet[] = [];
  /** Water's own splash parts, one per popped ball (mode 6). */
  private novas: WaterSlot[] = [];
  /** The splash sheets on the floor (mode 7). */
  private splashes: SplashSheet[] = [];
  /** The Water spray's sheet made radial (mode 8). */
  private radials: RadialSheet[] = [];
  private balls: THREE.InstancedMesh;
  private ballW: Float32Array;
  private jolt = new THREE.Vector3();
  private hits: { t: number; n: number; ux: number; uz: number }[] = [];
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion();
  private v = new THREE.Vector3(); private s = new THREE.Vector3(); private x = new THREE.Vector3(1, 0, 0); private d = new THREE.Vector3();
  private nb = 0;

  constructor(private heightAt: HeightAt) {
    const b = ballMesh(MAX_BALLS, 'missile.water.ball');
    this.balls = b.mesh; this.ballW = b.w;
    this.group.add(this.B.mesh, this.S.mesh, this.balls);
    for (let i = 0; i < MAX_VOL; i++) { const v = new LiquidVol(); this.vols.push(v); this.group.add(v.mesh); }
    for (let i = 0; i < MAX_WET; i++) { const w = new Wet(heightAt); this.wets.push(w); this.group.add(w.decal.mesh); }
    for (let i = 0; i < MAX_WET; i++) { const s = new SplashSheet(heightAt); this.splashes.push(s); this.group.add(s.decal.mesh); }
    for (let i = 0; i < MAX_WET; i++) { const s = new RadialSheet(401 + i * 13); this.radials.push(s); this.group.add(s.sheet.mesh); }
  }

  /** Where rock r's centre is at s into its flight. */
  private at(r: MissileRec, s: number): V3 {
    const x = r.x0 + r.vx * s, z = r.z0 + r.vz * s;
    return [x, this.heightAt(x, z) + r.y, z];
  }

  update(td: number, rocks: readonly MissileRec[], charges: readonly ChargeRec[], lights: SpellLights | null): void {
    const mode = Math.round(K.k.uKMode.v);
    this.B.begin(); this.S.n = 0; this.nb = 0; this.hits.length = 0;
    const bu = (this.balls.material as THREE.ShaderMaterial).uniforms;
    bu.uClock.value = td; bu.uSolid.value = mode === 5 ? 1 : 0;
    this.S.u.uClock.value = td;
    let vi = 0, wi = 0, ni = 0, si = 0, ri = 0;
    for (const r of rocks) {
      const tau = td - r.t0;
      if (tau < 0) continue;
      const tEnd = r.end - r.t0, fl = Math.min(tau, tEnd), imp = r.end === Infinity ? -1 : td - r.end;
      if (imp > this.linger) continue;
      const sp = Math.hypot(r.vx, r.vz) || 1, dir: V3 = [r.vx / sp, 0, r.vz / sp], side: V3 = [-dir[2], 0, dir[0]];
      const n = r.n, rg = ringsOf(r), R = r.r * K.k.uKSize.v;
      const head = this.at(r, fl);
      const tail = Math.min(sp * fl, (1.6 + 0.55 * n) * K.k.uKTail.v);
      const b: Ball = { r, n, R, sp, dir, side, tau, fl, imp, head, tail, floor: this.heightAt(head[0], head[2]), rg };
      if (imp >= 0) this.hits.push({ t: r.end, n: rg[2], ux: dir[0], uz: dir[2] });
      // modes 6 and up: mode 5's balloon in flight and its burst, then another of Water's own looks carries the water out
      const balloon = mode >= 5;
      if (mode === 0 || mode === 3 || mode === 4) { if (vi < MAX_VOL) this.liquid(this.vols[vi++], b, td, mode === 3, mode === 4); }
      else if (balloon) { if (imp < 0) this.ball(b, true); }
      else if (imp < 0.06) this.ball(b);
      if (mode === 1) this.streamTail(b);
      if (mode === 2) this.sheetTail(b);
      this.drips(b, balloon);
      if (imp >= 0) {
        if (mode === 1 || mode === 3) this.sloshPieces(b, mode === 3);
        if (mode === 2) this.sloshSheet(b);
        if (mode === 5) this.pop(b);
        else if (mode === 6) { this.pop(b, false, K.k.uKCrown.v > 0.5); if (ni < MAX_WET) this.nova(this.waterSlot(ni++), b, td, lights); }
        else if (mode === 7) { this.pop(b, false); if (si < MAX_WET) this.sheetSplash(this.splashes[si++], b); }
        else if (mode === 8) { this.pop(b, false); if (ri < MAX_WET) this.spraySheet(this.radials[ri++], b); }
        else if (mode === 4) { this.crest(b); this.crestSpray(b); } else this.sloshEdge(b, mode);
        if (mode !== 6 && wi < MAX_WET) this.wet(this.wets[wi++], b);
        if (imp < 0.6 && mode !== 6) {
          const c = add(head, dir, 0.3 * rg[1]);
          lights?.add(c[0], b.floor + 0.6, c[2], 0x9fdcff, (0.6 + 0.25 * rg[2]) * Math.exp(-imp / 0.2), rg[2] + 1);
        }
      }
      for (const h of r.through) this.passSplash(b, h);
    }
    for (const c of charges) this.charge(c, td);
    for (let i = vi; i < MAX_VOL; i++) this.vols[i].mesh.visible = false;
    for (let i = wi; i < MAX_WET; i++) this.wets[i].decal.mesh.visible = false;
    for (let i = ni; i < this.novas.length; i++) this.novas[i].hide();
    for (let i = si; i < MAX_WET; i++) this.splashes[i].decal.mesh.visible = false;
    for (let i = ri; i < MAX_WET; i++) this.radials[i].sheet.mesh.visible = false;
    this.balls.count = Math.min(this.nb, MAX_BALLS); this.balls.instanceMatrix.needsUpdate = true;
    (this.balls.geometry.attributes.aW as THREE.BufferAttribute).needsUpdate = true;
    this.B.end(); this.S.end();
  }

  /** One ball instance at p, radius `rad`, its frame's x along `dir`, scaled (along, up, across); its wobble, tear and foam. */
  private place(p: V3, rad: number, dir: V3, sc: V3, seed: number, wob: number, tear: number, foam: number): void {
    const i = this.nb++;
    if (i >= MAX_BALLS) return;
    this.q.setFromUnitVectors(this.x, this.d.set(dir[0], dir[1], dir[2]).normalize());
    this.m.compose(this.v.set(p[0], p[1], p[2]), this.q, this.s.set(rad * sc[0], rad * sc[1], rad * sc[2]));
    this.balls.setMatrixAt(i, this.m);
    this.ballW.set([seed % 97, wob, tear, foam], i * 4);
  }

  /**
   * The ball in flight: stretched along its flight and drawn out behind into a teardrop (the faster, the more), squashed
   * as it leaves the charge, and flattened wide against what it hits for the moment before it bursts.
   */
  private ball(b: Ball, solid = false): void {
    let sc: V3, p = b.head;
    if (b.imp >= 0) { sc = [0.7, 0.9, 1.35]; p = add(p, b.dir, -b.R * 0.25); }
    else {
      const k = smooth(0, 0.08, b.tau);
      sc = [0.85 + (1.25 - 0.85) * k, 1.1 + (0.9 - 1.1) * k, 1.1 + (0.92 - 1.1) * k];
      // mode 5: a water balloon, a little bigger than the rock, its skin jiggling along the flight
      if (solid) { const j = 0.08 * Math.sin(b.tau * 26 + (b.r.seed % 7)) * k; sc = [sc[0] + j, sc[1] - j, sc[2] - 0.5 * j]; }
    }
    this.place(p, b.R * (solid ? 1.25 : 1), b.dir, sc, b.r.seed, 0.22, b.imp >= 0 ? 0 : (solid ? 0.6 : 0.45) * smooth(0, 0.1, b.tau), 1);
  }

  private charge(c: ChargeRec, td: number): void {
    const dir: V3 = [c.ax, 0, c.az], R = c.r * K.k.uKSize.v, p: V3 = [c.x, c.y, c.z];
    const Rc = R * (0.35 + 0.65 * c.k);
    this.place(p, Rc, dir, [1, 1, 1], c.seat * 7 + 3, 0.35, 0, 0.35);
    // drops drawn in to it, spiralling
    const m = 10 + 2 * c.n;
    for (let j = 0; j < m; j++) {
      const sd = c.seat * 31 + j * 5.3, per = 0.5 + 0.3 * hash(sd), ph = ((td / per + hash(sd + 1)) % 1 + 1) % 1;
      const rad = Rc + R * 1.6 * (1 - ph), ang = hash(sd + 2) * 6.2832 + ph * 2.5, y = (hash(sd + 3) - 0.5) * R * 1.4 * (1 - ph);
      const q: V3 = [p[0] + Math.cos(ang) * rad, p[1] + y, p[2] + Math.sin(ang) * rad];
      const q2: V3 = [p[0] + Math.cos(ang - 0.25) * (rad + R * 0.25), p[1] + y, p[2] + Math.sin(ang - 0.25) * (rad + R * 0.25)];
      this.B.seg(q, q2, 0.035 + 0.025 * hash(sd + 4), smooth(0, 0.2, ph) * (1 - smooth(0.85, 1, ph)), sd, P.bead, 0);
    }
  }

  /** Water thrown on from the break: th off the flight line, a 0 (the first, fastest) .. 1 (the last), `i` s after it. */
  private strand(b: Ball, th: number, a: number, i: number): { p: V3; v: V3; land: number } {
    const T = i - a * 0.12;
    const c = Math.cos(th), s = Math.sin(th), u: V3 = [b.dir[0] * c + b.side[0] * s, 0, b.dir[2] * c + b.side[2] * s];
    if (T <= 0) return { p: b.head, v: [0, 0, 0], land: 0 };
    // heavy water: thrown on at about the ball's speed, slowed hard, the first of it reaching the outer ring
    const D = farR(b.rg[2], th) * (0.84 - 0.45 * a) * K.k.uKSlosh.v * (0.85 + 0.15 * c);
    const tau = 0.13 + 0.07 * a, e = 1 - Math.exp(-T / tau), dist = D * e + 0.15 * T * (1 - a), vh = (D / tau) * (1 - e);
    const vy = 0.8 + 1.8 * (1 - a) * (0.6 + 0.4 * hash(th * 13 + a * 7));
    const y0 = b.head[1], yf = b.floor + 0.03;
    let y = y0 + vy * T - 0.5 * G * T * T, vyy = vy - G * T, land = 0;
    if (y <= yf) { y = yf; vyy = 0; land = 1; }
    return { p: [b.head[0] + u[0] * dist, y, b.head[2] + u[2] * dist], v: [u[0] * vh, vyy, u[2] * vh], land };
  }

  // ---- mode 0 ----

  /** The liquid: the head, its tail as blobs melting into it and pinching off, then the slosh as blobs flattening on. */
  private liquid(v: LiquidVol, b: Ball, td: number, thin = false, noSlosh = false): void {
    const { R, imp, head, dir, side, r, sp } = b, u = v.u;
    v.n = 0;
    const loc = (p: V3): V3 => { const dx = p[0] - head[0], dz = p[2] - head[2]; return [dx * dir[0] + dz * dir[2], p[1] - head[1], dx * side[0] + dz * side[2]]; };
    // the head: stretched in flight, gone into the slosh on the hit
    const hk = imp < 0 ? 1 : 1 - smooth(0, 0.08, imp);
    const sq = smooth(0, 0.08, b.tau);
    // (a liquid's squash and stretch: the ball pulsing along its flight as it wobbles)
    const pulse = 0.1 * Math.sin(b.tau * 22 + (r.seed % 7)) * sq;
    if (hk > 0) v.blob([imp < 0 ? 0 : -R * 0.2, 0, 0], R * hk, [0.85 + 0.45 * sq + pulse, 1.1 - 0.2 * sq - 0.5 * pulse, 1.1 - 0.18 * sq - 0.5 * pulse], 0.5);
    // the tail: drops left along the path, sinking and shrinking with the time since the ball passed
    const NT = 11;
    for (let k = 1; k <= NT; k++) {
      const dd = (k / NT) * b.tail, s = b.fl - dd / sp;
      if (s < 0) break;
      const age = b.tau - s, q = k / NT;
      const p = this.at(r, s);
      p[1] -= 0.9 * age * age + 0.25 * age;
      const rad = R * (0.72 * Math.pow(1 - q, 1.1) + 0.06) * (imp < 0 ? 1 : 1 - smooth(0, 0.35, imp));
      v.blob(loc(p), rad, [1.7, 0.85, 0.9], 0.1 + 0.3 * (1 - q) * (k === 1 ? 1 : 0));
    }
    // the slosh: water thrown on in a fan, arcing down and lying flat as it lands, thinning away (mode 4: the crest)
    if (imp >= 0 && !noSlosh) {
      // a forward wave: its first water a crest standing at the front, the rest a thin sheet behind it, draining
      // quickly into the wet patch once it lies flat (no standing pool)
      const NA = 11, NAA = 3;
      for (let j = 0; j < NA; j++) for (let k = 0; k < NAA; k++) {
        const th = ((j + 0.5) / NA - 0.5) * 2.0 + (hash(r.seed + j * 3 + k) - 0.5) * 0.12, a = k / (NAA - 1);
        // mode 3: no crest (the thrown streamers are the front); the sheet behind it thin and low, smeared on
        if (thin && k === 0) continue;
        const st = this.strand(b, th, a, imp);
        if (imp - a * 0.12 <= 0) continue;
        const grow = smooth(0, 0.06, imp - a * 0.12), fl = st.land;
        const fade = 1 - smooth(0.45, 1.0 - 0.1 * a, imp);
        // big enough to meet its neighbours across the fan on a big splash (one body of water, never a ring of blobs)
        const rad = Math.max(R * (0.55 - 0.2 * a), (0.15 - 0.04 * a) * b.rg[2]) * grow * fade * (thin ? 0.75 : 1);
        const crest = 1 - a;
        if (thin) v.blob(loc(st.p), rad, [2.2 + 0.6 * fl, 0.5 - 0.25 * fl, 1.3 + 0.3 * fl], 0);
        else v.blob(loc(st.p), rad, [1.5 + 0.6 * fl, (0.65 - 0.25 * fl) * (0.55 + 0.45 * crest), 1.15 + 0.3 * fl], a < 0.3 ? 0.45 : 0);
      }
    }
    // mode 4: the wave's body, a row of liquid under the crest's shoulder and back (the sheet is only its lip and film)
    // (it melts into the film as the wave collapses: no row of drops left standing)
    if (imp >= 0 && noSlosh && imp < 0.8) {
      const NCB = 9, melt = 1 - smooth(0.45, 0.8, imp);
      for (let j = 0; j < NCB; j++) {
        const vv = ((j + 0.5) / NCB) * 2 - 1;
        const top = this.crestAt(b, vv, 0.32, imp), H = top[1] - b.floor;
        if (H < 0.15) continue;
        for (const q of [0.42, 0.62]) {
          const p = this.crestAt(b, vv, q, imp);
          p[1] = b.floor + H * (q < 0.5 ? 0.42 : 0.25);
          v.blob(loc(p), H * (q < 0.5 ? 0.55 : 0.42) * melt, [1.3, 1.0, 1.35], q < 0.5 ? 0.3 : 0);
        }
      }
    }
    u.uP.value.set(head[0], head[1], head[2]); u.uDir.value.set(dir[0], 0, dir[2]); u.uSide.value.set(side[0], 0, side[2]);
    u.uNB.value = v.n; u.uK.value = R * 0.55 + 0.06 + (imp >= 0 ? 0.1 * smooth(0, 0.15, imp) : 0); u.uFloorL.value = b.floor + 0.01 - head[1];
    u.uClock.value = td; u.uSalt.value = (r.seed % 97) * 0.37; u.uSeed.value = r.seed % 997;
    // the box: round every blob
    const lo = new THREE.Vector3(1e3, 1e3, 1e3), hi = new THREE.Vector3(-1e3, -1e3, -1e3);
    for (let i = 0; i < v.n; i++) {
      const B = u.uB.value[i], S = u.uS.value[i], k = u.uK.value + 0.05;
      lo.min(this.v.set(B.x - B.w * S.x - k, B.y - B.w * S.y - k, B.z - B.w * S.z - k));
      hi.max(this.v.set(B.x + B.w * S.x + k, B.y + B.w * S.y + k, B.z + B.w * S.z + k));
    }
    lo.y = Math.max(lo.y, u.uFloorL.value - 0.02);
    u.uLo.value.copy(lo); u.uHi.value.copy(hi);
    v.mesh.visible = v.n > 0;
  }

  // ---- mode 1 ----

  /** The tail as pieces shed off the ball: streamers drawn out behind it, beads and foam flecks, sinking. */
  private streamTail(b: Ball): void {
    const { r, n, R, sp, dir, side, tau, fl, imp } = b, up: V3 = [0, 1, 0];
    const rate = 60 + 14 * n, life = (0.3 + 0.07 * n) * K.k.uKTail.v;
    const k0 = Math.max(0, Math.floor((tau - life) * rate)), k1 = Math.floor(fl * rate);
    for (let k = k0; k <= k1; k++) {
      const ts = k / rate, a = tau - ts;
      if (a < 0 || a > life || ts > fl) continue;
      const q = a / life, sd = r.seed * 0.13 + k * 7.77;
      const ang = hash(sd) * 6.2832, rad = R * (0.2 + 0.5 * hash(sd + 1)) * (0.5 + 0.7 * q);
      let p = this.at(r, ts);
      p = add(add(add(p, side, Math.cos(ang) * rad), up, Math.sin(ang) * rad * 0.6), dir, sp * 0.12 * a - R * 0.4);
      p[1] -= 0.5 * G * 0.35 * a * a;
      const kind = hash(sd + 5) < 0.55 ? P.streamer : hash(sd + 6) < 0.7 ? P.bead : P.foam;
      const fade = (imp < 0 ? 1 : Math.exp(-imp / 0.25)) * Math.pow(1 - q, 0.7);
      if (kind === P.streamer) {
        const half = R * (0.9 * Math.pow(1 - q, 1.6) + 0.05) * (0.7 + 0.5 * hash(sd + 2));
        const len = half * (2.2 + 1.5 * (1 - q));
        this.B.seg(add(p, dir, half * 0.2), add(p, dir, -len), half, fade, sd, P.streamer, q);
      } else if (kind === P.bead) {
        this.B.seg(p, add(add(p, dir, -0.08 - 0.12 * (1 - q)), up, 0.03), 0.04 + 0.04 * hash(sd + 3), fade, sd, P.bead, q);
      } else {
        this.B.seg(p, add(p, dir, -R * 0.3), R * (0.25 + 0.25 * hash(sd + 3)) * (1 - q), fade * 0.8, sd, P.foam, q);
      }
    }
  }

  /** The slosh as a fan of streaks, beads and foam thrown on, arcing down, sliding and thinning on the floor. */
  private sloshPieces(b: Ball, front = false): void {
    const { r, R, imp, rg } = b;
    if (imp > 1.6) return;
    // front (mode 3): only the first water, flung on as long thin streaks and droplets over the liquid sheet, no foam
    const m = Math.round(front ? 50 + 18 * rg[2] : 70 + 22 * rg[2]);
    for (let j = 0; j < m; j++) {
      const sd = r.seed * 0.61 + j * 4.37;
      const th = Math.sign(hash(sd) - 0.5) * Math.pow(Math.abs(hash(sd) - 0.5) * 2, 1.3) * 1.25;
      const a = front ? 0.45 * Math.pow(hash(sd + 1), 1.5) : hash(sd + 1);
      const st = this.strand(b, th, a, imp);
      if (imp - a * 0.12 <= 0) continue;
      const life = front ? 0.55 + 0.35 * hash(sd + 2) : 0.9 + 0.5 * hash(sd + 2), q = imp / life;
      if (q >= 1) continue;
      const k = (1 - smooth(0.55, 1, q)) * (st.land ? 0.85 : 1);
      const vlen = Math.hypot(st.v[0], st.v[1], st.v[2]);
      const kind = hash(sd + 3) < (front ? 0.55 : 0.62) ? P.streamer : front || hash(sd + 4) < 0.8 ? P.bead : P.foam;
      const back = Math.min((kind === P.bead ? 0.012 : front ? 0.07 : 0.045) * vlen, R * (front ? 3.5 : 2.5)) + 0.02;
      const tl: V3 = vlen > 1e-3 ? add(st.p, st.v, -back / vlen) : st.p;
      const half = kind === P.streamer ? R * (front ? 0.22 + 0.2 * (1 - a) : 0.32 + 0.3 * (1 - a)) * (0.7 + 0.6 * hash(sd + 5)) * (st.land ? 1.3 : 1)
        : kind === P.bead ? (0.04 + 0.05 * hash(sd + 5)) * (front ? 0.8 + 0.1 * rg[2] : 1) : R * (0.3 + 0.3 * hash(sd + 5));
      this.B.seg(st.p, tl, half, k, sd, kind, q);
    }
  }

  // ---- mode 2 ----

  /** The tail as one sheet of water: as wide as the ball where it leaves it, tapering, its old end sinking and torn. */
  private sheetTail(b: Ball): void {
    const { r, R, sp, side, tau, fl, imp, tail } = b;
    if (tail < 0.05) return;
    const fade = imp < 0 ? 1 : Math.exp(-imp / 0.22);
    if (fade < 0.02) return;
    this.S.sheet((i, j) => {
      const a = i / (NR - 1), v = (j / (NC - 1)) * 2 - 1;
      const dd = a * tail, s = Math.max(0, fl - dd / sp), age = tau - s;
      const p = this.at(r, s);
      const w = R * (0.92 * Math.pow(1 - a, 1.2) + 0.04) * (1 + 0.3 * age);
      return [p[0] + side[0] * v * w, p[1] - 0.8 * age * age - 0.2 * age + w * 0.55 * (1 - v * v) - R * 0.15, p[2] + side[2] * v * w];
    }, (i) => fade * (1 - smooth(0.75, 1, i / (NR - 1))), imp < 0 ? 0 : imp, 0, r.seed);
  }

  /** The slosh as a fan-shaped sheet: each column a strand of water flying on and falling flat, the first of it the lip. */
  private sloshSheet(b: Ball): void {
    const { r, imp } = b;
    if (imp > 1.6) return;
    const fade = 1 - smooth(0.6, 1.5, imp);
    this.S.sheet((i, j) => {
      const a = i / (NR - 1), th = ((j / (NC - 1)) * 2 - 1) * 1.2;
      return this.strand(b, th, a, imp).p;
    }, (i) => fade * (1 - 0.4 * (i / (NR - 1))), imp, 1, r.seed);
  }

  // ---- mode 4 ----

  /**
   * A point on the travelling crest, `i` s after the hit: column v (-1..1 across), row q (0 the lip's tip .. 1 the
   * thin film back at the break). The crest runs on along the flight as the wet patch's front does, its middle leading,
   * its width the outer ring's chord where it is; its lip curls forward and over, one side first, and the wave collapses
   * into a film by about 0.9 s.
   */
  private crestAt(b: Ball, v: number, q: number, i: number): V3 {
    const { rg, R, dir, side, head, floor } = b, R3 = rg[2];
    const ii = Math.max(0, i - 0.05 * (v + 1));
    const xe = 1.3 * R3 * K.k.uKSlosh.v;
    const xc = xe * (1 - Math.exp(-ii / 0.16)) * (1 - 0.25 * v * v);
    const H = ((R * 1.2 + 0.25 * R3) * smooth(0, 0.07, ii) * (1 - smooth(0.3, 0.85, ii)) + 0.03) * (1 - 0.55 * v * v);
    const curl = smooth(0.04, 0.45, ii);
    const qs = 0.32;
    let x: number, y: number;
    const xs = xc - 0.15 * H;
    if (q >= qs) {
      // the wave's back: from the shoulder down to a thin film at the break
      const t = (q - qs) / (1 - qs);
      x = xs * (1 - t); y = Math.max(0.03, H * Math.pow(1 - t, 2.2));
    } else {
      // the lip: an arc from the shoulder's top, leaving up and on, turning over and down as it curls
      const t = 1 - q / qs, L = 0.6 * H + 0.05, Phi = 0.5 + 2.4 * curl, rho = L / Phi, a0 = 1.0, s = t * L;
      x = xs + rho * (Math.sin(a0) - Math.sin(a0 - s / rho));
      y = Math.max(0.03, H - rho * Math.cos(a0) + rho * Math.cos(a0 - s / rho));
    }
    const hw = Math.sqrt(Math.max(0, R3 * R3 - (x - 0.3 * R3) ** 2)) * 0.9;
    const z = v * hw;
    return [head[0] + dir[0] * x + side[0] * z, floor + y, head[2] + dir[2] * x + side[2] * z];
  }

  private crest(b: Ball): void {
    const { r, imp } = b;
    if (imp > 1.3) return;
    const fade = 1 - smooth(0.75, 1.3, imp);
    this.S.sheet((i, j) => this.crestAt(b, (j / (NC - 1)) * 2 - 1, i / (NR - 1), imp),
      (i) => fade * (0.97 - 0.4 * smooth(0.4, 1, i / (NR - 1))), imp * 0.6, 0.45, r.seed);
  }

  /** Spray torn off the lip as it curls: long streamers and a few unequal drops flung on and up (more on a big splash). */
  private crestSpray(b: Ball): void {
    const { r, R, imp, rg, dir, floor } = b, R3 = rg[2];
    const m = Math.round(4 + 5 * R3);
    for (let j = 0; j < m; j++) {
      const sd = r.seed * 0.83 + j * 5.9, born = 0.07 + 0.3 * hash(sd), a = imp - born, life = 0.45 + 0.3 * hash(sd + 1);
      if (a < 0 || a > life) continue;
      const v = (hash(sd + 2) - 0.5) * 1.7, p0 = this.crestAt(b, v, 0, born);
      const fwd = 2 + 3 * hash(sd + 3) + 0.25 * R3, up = 1.5 + 2.5 * hash(sd + 4) + 0.2 * R3;
      const y = p0[1] + up * a - 0.5 * G * a * a;
      if (y < floor + 0.02) continue;
      const p: V3 = [p0[0] + dir[0] * fwd * a, y, p0[2] + dir[2] * fwd * a];
      const vel: V3 = [dir[0] * fwd, up - G * a, dir[2] * fwd], vl = Math.hypot(vel[0], vel[1], vel[2]) || 1;
      const k = 1 - smooth(0.6, 1, a / life), drop = hash(sd + 5) < 0.3;
      if (drop) this.B.seg(p, add(p, vel, -0.02 / vl), R * (0.12 + 0.22 * hash(sd + 6)), k, sd, P.bead, a);
      else this.B.seg(p, add(p, vel, -(0.08 + 0.06 * hash(sd + 6)) * Math.min(vl, 6) / vl), R * (0.15 + 0.3 * hash(sd + 7)), k, sd, P.streamer, a);
    }
  }

  // ---- mode 5 ----

  /**
   * Where a piece of the pop is `T` s after it: thrown off the break in direction th to land `D` on, `vy` up; slowed in
   * the air so it lands at D. Its landing time and whether it has landed.
   */
  private flung(b: Ball, th: number, D: number, vy: number, T: number): { p: V3; v: V3; tl: number; u: V3 } {
    const c = Math.cos(th), s = Math.sin(th), u: V3 = [b.dir[0] * c + b.side[0] * s, 0, b.dir[2] * c + b.side[2] * s];
    const h = Math.max(0.05, b.head[1] - b.floor);
    const tl = (vy + Math.sqrt(vy * vy + 2 * G * h)) / G, tau = 0.22, norm = 1 - Math.exp(-tl / tau);
    const Tc = Math.min(T, tl), e = 1 - Math.exp(-Tc / tau);
    const dist = (D * e) / norm, vh = T < tl ? (D / tau) * (1 - e) / norm : 0;
    const y = T < tl ? b.head[1] + vy * T - 0.5 * G * T * T : b.floor + 0.02;
    return { p: [b.head[0] + u[0] * dist, Math.max(b.floor + 0.02, y), b.head[2] + u[2] * dist], v: [u[0] * vh, T < tl ? vy - G * T : 0, u[2] * vh], tl, u };
  }

  /**
   * The water balloon popping: its skin bursts in a flash of torn foam, and the water inside is flung out at once as
   * petals of sheet, streamers and blobs of uneven sizes, radial but thrown farther on along the flight (the sim's outer
   * ring's reach), falling and splattering onto the floor into the wet patch. More runes: a bigger, more violent pop.
   */
  private pop(b: Ball, pieces = true, crown = true): void {
    const { r, R, imp, rg, head } = b, R3 = rg[2], Rb = R * 1.25;
    const g = Math.min(1, Math.max(0, (b.n - 2) / 3)), slosh = K.k.uKSlosh.v;
    // the rupture: the skin blown out white for an instant
    if (imp < 0.06) {
      const k = imp / 0.06;
      this.place(head, Rb * (1 + (0.4 + 0.5 * g) * k), b.dir, [1, 1 - 0.3 * k, 1], r.seed, 0.4, 0, 1.5 + (1 - k));
    }
    // a big pop: heavy sheets of water thrown on along the flight on top of the crown
    const heavy = g > 0.3 ? 2 : 0;
    // petals: the burst skin and the water behind it thrown out as sheets, a crown opening and falling flat
    // (short-lived and torn: they tear into the streamers, which carry the water out to the reach)
    if (imp < 0.4 && crown) {
      // a few wide, torn sheets rooted round the burst skin (not at one centre point, which reads as an umbrella's ribs),
      // their outer edges ragged
      const np = 4 + Math.round(2 * g), fade = 1 - smooth(0.12, 0.4, imp);
      for (let p = 0; p < np + heavy; p++) {
        const fw = p >= np, sd = r.seed * 0.37 + p * 7.13;
        // the heavy ones: either side of the flight line, thrown farther and lower
        const th0 = fw ? (p - np - 0.5) * 0.7 + (hash(sd) - 0.5) * 0.3 : ((p + 0.7 * hash(sd)) / np) * Math.PI * 2 - Math.PI;
        const w = fw ? 0.38 : (Math.PI / np) * (0.75 + 0.3 * hash(sd + 1));
        const reach = (fw ? 0.75 + 0.15 * hash(sd + 2) : 0.4 + 0.25 * hash(sd + 2)) * slosh, vy0 = (fw ? 1.2 : 1.5 + 1.5 * g) * (0.7 + 0.6 * hash(sd + 3));
        this.S.sheet((i, j) => {
          const s = i / (NR - 1), cj = (j / (NC - 1)) * 2 - 1, th = th0 + cj * w;
          const rag = 1 + (0.22 * Math.sin(cj * 5.3 + sd) + 0.12 * Math.sin(cj * 11.7 + sd * 1.7)) * (1 - s);
          const D = farR(R3, th) * reach * (1 - 0.75 * s) * rag + Rb * 0.75;
          return this.flung(b, th, D, vy0 * (1 - 0.6 * s), imp).p;
        }, (i) => fade * smooth(0, 0.025, imp) * (1 - 0.25 * (i / (NR - 1))), imp * 2.5, 0.12, sd);
      }
    }
    if (!pieces) return;
    // streamers and blobs, uneven, thrown out in every direction and more of them on along the flight
    // (few and big, sizes spread wide: a few heavy gouts, some medium, a handful small; never a field of equal chips)
    const m = Math.round(8 + 8 * g + R3);
    for (let j = 0; j < m; j++) {
      const sd = r.seed * 0.71 + j * 3.37;
      const th = hash(sd) < 0.45 ? (hash(sd + 1) - 0.5) * 1.5 : (hash(sd + 1) - 0.5) * Math.PI * 2;
      const D = farR(R3, th) * (0.55 + 0.5 * hash(sd + 2)) * slosh, vy = (0.8 + 2.0 * hash(sd + 3)) * (1 + 0.4 * g);
      // the first few are gouts: heavy chunks of the balloon's own water (its solid body), arcing down and flattening
      // into splats; even a small pop has three
      const ng = 3 + Math.round(5 * g), gout = j < ng;
      const sz = gout ? R * (0.22 + 0.38 * hash(sd + 4)) * (1 + 0.2 * g) : R * (0.18 + 0.75 * hash(sd + 4) ** 1.3) * (1 + 0.3 * g), kd = gout ? 1 : hash(sd + 5);
      // (the gouts carry the ball's momentum: thrown on and to the sides, low, landing within about 0.35 s)
      // (spread evenly across the forward arc, jittered: never all to one side)
      const tg = ((j + 0.2 + 0.6 * hash(sd + 9)) / ng - 0.5) * 2.6;
      const f = gout ? this.flung(b, tg, farR(R3, tg) * (0.6 + 0.35 * hash(sd + 2)) * slosh, -1.5 + 1.8 * hash(sd + 3), imp) : this.flung(b, th, D, vy, imp), vl = Math.hypot(f.v[0], f.v[1], f.v[2]) || 1;
      if (gout) {
        // drawn as torn streamers (soft ragged edges, stretched along the throw), two overlapping of unequal width so
        // no two read alike; never a disc with a rim
        const a = imp - f.tl;
        if (a < 0) {
          const len = sz * 0.9 * Math.min(vl, 8) / 8;
          this.B.seg(f.p, add(f.p, f.v, -len / vl), sz * 1.05, 1, sd, P.drop, imp);
          const off: V3 = [f.v[2] / vl * sz * 0.35, 0, -f.v[0] / vl * sz * 0.35];
          this.B.seg(add(f.p, off, 1), add(add(f.p, off, 1), f.v, -0.6 * len / vl), sz * (0.35 + 0.3 * hash(sd + 10)), 0.9, sd + 1, P.drop, imp);
        } else if (a < 0.55) this.splat(f.p, f.u, sz * 1.05, a, sd);
        continue;
      }
      if (imp < f.tl) {
        // a blob is a short fat streamer (water, not a ball with an outline); the rest long streamers and a few drops
        const len = sz * (0.3 + 0.9 * Math.min(vl, 8) / 8);
        this.B.seg(f.p, add(f.p, f.v, -len / vl), kd < 0.35 ? sz * 1.2 : sz * 0.7, smooth(0, 0.02, imp), sd, P.drop, imp);
        // a big one is two lobes still joined (a gout tearing in two), not a single bead or a long smear
        if (sz > R * 0.5) {
          const off: V3 = [f.v[2] / vl * sz * 0.6, 0.15 * sz, -f.v[0] / vl * sz * 0.6];
          this.B.seg(add(f.p, off, 1), add(add(f.p, off, 1), f.v, -0.7 * len / vl), sz * (0.5 + 0.3 * hash(sd + 11)), smooth(0, 0.02, imp), sd + 2, P.drop, imp);
        }
      } else if (imp - f.tl < 0.5 && sz > R * 0.3) this.splat(f.p, f.u, kd < 0.35 ? sz * 1.2 : sz * 0.7, imp - f.tl, sd);
    }
  }

  /**
   * A drop landed `a` s ago at p, flying along u: it slaps flat where it lands and spreads a little, sliding on only a
   * short way against the floor's friction (never shooting on), then soaks away into the wet patch.
   */
  private splat(p: V3, u: V3, half: number, a: number, sd: number): void {
    const sp = smooth(0, 0.06, a), slide = half * 0.5 * (1 - Math.exp(-a / 0.05)), gone = 1 - smooth(0.12, 0.5, a);
    // (head and tail about the middle, so it lies round, not as a cone)
    this.B.seg(add(p, u, slide + half * 0.15), add(p, u, slide - half * 0.15), half * (1.3 + 0.6 * sp), 0.95 * gone, sd, P.splat, a / 0.5);
  }

  // ---- mode 6 ----

  private waterSlot(i: number): WaterSlot {
    while (this.novas.length <= i) { const s = new WaterSlot(733 + this.novas.length * 19, this.heightAt); this.novas.push(s); this.group.add(s.group); }
    return this.novas[i];
  }

  /**
   * After the pop, the Water nova's own splash (water.ts: the foam wall thrown out under drag, its beads, the bluish wet
   * floor) carries the water out, as one splash whose reach is the sim's outer ring: its centre slides on along the flight
   * to the outer ring's as it spreads (so it runs on farther than back), its wall taller and its beads thrown farther
   * toward the way the ball flew.
   */
  private nova(s: WaterSlot, b: Ball, td: number, lights: SpellLights | null): void {
    const { head, dir, rg, r, imp } = b, R3 = rg[2], on = K.k.uKAhead.v;
    const k = Math.min(1, waterSplashFront(R3, imp) / (R3 * 1.05));
    const cx = head[0] + dir[0] * on * R3 * k, cz = head[2] + dir[2] * on * R3 * k;
    drawWaterSplash(s, {
      key: `mud:${r.slot}:${r.t0}`, a: imp, clock: td, R: R3 * K.k.uKSlosh.v, douse: false, cx, cy: cz, beadX: head[0], beadY: head[2],
      wetX: cx, wetY: cz, coverX: head[0] + dir[0] * on * R3, coverY: head[2] + dir[2] * on * R3,
      face: Math.atan2(dir[2], dir[0]), half: Math.PI, lead: K.k.uKLead.v, sheen: 0.2,
    }, this.heightAt, lights);
  }

  // ---- mode 7 ----

  private sheetSplash(s: SplashSheet, b: Ball): void {
    const { head, dir, rg, r, imp } = b, R3 = rg[2] * K.k.uKSlosh.v;
    const cx = head[0] + dir[0] * 0.3 * R3, cz = head[2] + dir[2] * 0.3 * R3, p = R3 * 1.6 + 0.6;
    s.decal.cover({ x0: cx - p, z0: cz - p, x1: cx + p, z1: cz + p });
    s.u.uC.value.set(head[0], head[2]); s.u.uDir.value.set(dir[0], dir[2]); s.u.uR3.value = R3;
    s.u.uAge.value = imp; s.u.uSalt.value = Math.floor(r.seed % 997); s.u.uK.value = 1;
  }

  // ---- mode 8 ----

  private spraySheet(s: RadialSheet, b: Ball): void {
    const { head, dir, rg, imp } = b, u = s.u;
    s.sheet.mesh.visible = imp < 0.8;
    u.uTime.value = imp; u.uR3.value = rg[2] * K.k.uKSlosh.v; u.uO.value.set(head[0], head[2]); u.uDir2.value.set(dir[0], dir[2]);
    u.uFloor.value = b.floor; u.uH0.value = Math.max(0.1, head[1] - b.floor); u.uLift.value = 0.25 + 0.12 * rg[2];
  }

  // ---- every mode ----

  /** Drips falling out of the ball's tail as it flies, and specks of silt. */
  /** `big`: mode 5's balloon sheds bigger, uneven drips, teal streaks that read at the game camera. */
  private drips(b: Ball, big = false): void {
    const { r, n, R, side, tau, fl } = b;
    const rate = 22 + 6 * n, life = 0.5;
    const k0 = Math.max(0, Math.floor((tau - life) * rate)), k1 = Math.floor(fl * rate);
    for (let k = k0; k <= k1; k++) {
      const ts = k / rate, a = tau - ts;
      if (a < 0 || a > life || ts > fl) continue;
      const sd = r.seed * 0.29 + k * 3.91;
      // uneven: some skipped, the rest shed at jittered moments (never an evenly spaced row of beads); mode 5 sheds in
      // clusters with gaps between them (a run of 3 moments on or off together), fewer of them
      if (hash(sd + 7) < (big ? 0.3 : 0.45)) continue;
      if (big && hash(r.seed * 0.13 + Math.floor(k / 3) * 7.7) < 0.35) continue;
      const p0 = this.at(r, ts - hash(sd + 8) * 0.8 / rate);
      const off = (hash(sd) - 0.5) * R * 1.2;
      const y = p0[1] - R * 0.5 - 0.5 * G * a * a, fy = this.heightAt(p0[0], p0[2]);
      if (y < fy) continue;
      const p: V3 = [p0[0] + side[0] * off, y, p0[2] + side[2] * off];
      const kk = 1 - smooth(0.7, 1, a / life);
      if (big) {
        // sizes spread wide, a few long dribbles, fading quickly
        const sz = (0.05 + 0.16 * hash(sd + 2) ** 2) * (0.8 + 0.15 * n), dl = hash(sd + 3) < 0.2 ? 4 : 1.2;
        const kq = 1 - smooth(0.35, 0.7, a / life);
        this.B.seg(p, [p[0] - b.dir[0] * sz * dl, p[1] + sz * (0.5 + 0.4 * dl) + G * a * 0.04, p[2] - b.dir[2] * sz * dl], sz, kq, sd, P.drop, 0);
      } else this.B.seg(p, [p[0], p[1] + 0.05 + G * a * 0.02, p[2]], (0.045 + 0.04 * hash(sd + 2)) * (0.8 + 0.15 * n), kk, sd, P.bead, 0);
    }
  }

  /** The slosh's lip torn into beads and foam (all modes: few in mode 1, which is all pieces), and a burst on the break. */
  private sloshEdge(b: Ball, mode: number): void {
    const { r, R, imp, head, dir, side, rg } = b;
    if (imp > 1.2) return;
    // the burst on the break: foam and beads flung up and on, short
    // (more, higher and further on a big splash: the burst of water a full charge needs)
    const m0 = Math.round(8 + 7 * rg[2]), big = 0.7 + 0.15 * rg[2];
    for (let j = 0; j < m0; j++) {
      const sd = r.seed * 0.77 + j * 6.1, life = 0.35 + 0.3 * hash(sd), q = imp / life;
      if (q >= 1) continue;
      const th = (hash(sd + 1) - 0.5) * 2.2, c = Math.cos(th), s = Math.sin(th);
      const spd = (2.5 + 4 * hash(sd + 2)) * big, vy = (1.5 + 3 * hash(sd + 3)) * big;
      const u: V3 = [dir[0] * c + side[0] * s, 0, dir[2] * c + side[2] * s];
      const y = Math.max(b.floor + 0.03, head[1] + vy * imp - 0.5 * G * imp * imp);
      const p: V3 = [head[0] + u[0] * spd * imp, y, head[2] + u[2] * spd * imp];
      const foam = hash(sd + 4) < 0.08;
      if (foam) this.B.seg(p, add(p, u, -R * 0.4), R * (0.3 + 0.35 * hash(sd + 5)) * (1 + q), 1 - smooth(0.4, 1, q), sd, P.foam, q);
      else this.B.seg(p, [p[0] - u[0] * spd * 0.012, p[1] - (vy - G * imp) * 0.012, p[2] - u[2] * spd * 0.012], (0.04 + 0.05 * hash(sd + 5)) * (0.8 + 0.1 * rg[2]), 1 - smooth(0.6, 1, q), sd, P.bead, q);
    }
    if (mode === 1) return;
    // beads off the slosh's lip, on the strands' fronts
    const m = Math.round(16 + 9 * rg[2]);
    for (let j = 0; j < m; j++) {
      const sd = r.seed * 0.53 + j * 8.3, th = (hash(sd) - 0.5) * 2.5, a = 0.05 * hash(sd + 1);
      const st = this.strand(b, th + (hash(sd + 2) - 0.5) * 0.2, a, imp - 0.02 * hash(sd + 3));
      if (st.land && imp > 0.7) continue;
      const vl = Math.hypot(st.v[0], st.v[1], st.v[2]);
      const p = add(st.p, st.v, vl > 1e-3 ? 0.06 * hash(sd + 4) : 0);
      const tl = vl > 1e-3 ? add(p, st.v, -0.01) : p;
      this.B.seg(p, tl, (0.04 + 0.05 * hash(sd + 5)) * (0.8 + 0.1 * rg[2]), (1 - smooth(0.5, 0.9, imp)), sd, P.bead, imp);
    }
  }

  /** A charged ball going through a body: a splash of beads and a streamer or two carried on past it. */
  private passSplash(b: Ball, h: MissileRec['through'][number]): void {
    const { r, R, dir, side } = b, t0 = b.tau - (h.t - r.t0);
    if (t0 < 0 || t0 > 0.6) return;
    const y0 = this.heightAt(h.x, h.z) + r.y, floor = this.heightAt(h.x, h.z);
    for (let j = 0; j < 10 + 2 * b.n; j++) {
      const sd = r.seed * 0.37 + h.who * 11 + j * 9.3, life = 0.35 + 0.25 * hash(sd + 1);
      if (t0 > life) continue;
      const th = (hash(sd + 2) - 0.5) * 1.8, spd = 3 + 5 * hash(sd + 3), vy = 1 + 2.5 * hash(sd + 4);
      const u: V3 = [dir[0] * Math.cos(th) + side[0] * Math.sin(th), 0, dir[2] * Math.cos(th) + side[2] * Math.sin(th)];
      const y = Math.max(floor + 0.03, y0 + vy * t0 - 0.5 * G * t0 * t0);
      const p: V3 = [h.x + u[0] * spd * t0, y, h.z + u[2] * spd * t0];
      const tl: V3 = [p[0] - u[0] * spd * 0.03, p[1] - (vy - G * t0) * 0.03, p[2] - u[2] * spd * 0.03];
      const streamer = j < 3;
      this.B.seg(p, streamer ? add(p, u, -R * 1.2) : tl, streamer ? R * 0.35 : 0.04 + 0.04 * hash(sd + 5), 1 - smooth(0.5, 1, t0 / life), sd, streamer ? P.streamer : P.bead, t0);
    }
  }

  private wet(w: Wet, b: Ball): void {
    const { head, dir, rg, r, imp } = b, R3 = rg[2];
    const cx = head[0] + dir[0] * 0.3 * R3, cz = head[2] + dir[2] * 0.3 * R3, p = R3 * 1.35 + 0.5;
    w.decal.cover({ x0: cx - p, z0: cz - p, x1: cx + p, z1: cz + p });
    w.u.uC.value.set(head[0], head[2]); w.u.uDir.value.set(dir[0], dir[2]); w.u.uR.value.set(rg[0], rg[1], rg[2]);
    w.u.uAge.value = imp; w.u.uSalt.value = (r.seed % 97) * 0.53; w.u.uK.value = K.k.uKWet.v; w.u.uRings.value = K.k.uKRings.v;
  }

  shake(t: number): THREE.Vector3 | null {
    this.jolt.set(0, 0, 0);
    for (const h of this.hits) {
      const s = t - h.t;
      if (s < 0 || s > 0.3 || h.n < 2) continue;
      const a = Math.min(0.05, 0.011 * (h.n - 1.6)) * Math.exp(-s / 0.08) * Math.cos(s * 55);
      this.jolt.x += h.ux * a; this.jolt.z += h.uz * a;
    }
    return this.jolt;
  }

  reset(): void {
    this.B.begin(); this.B.end(); this.S.n = 0; this.S.end();
    for (const v of this.vols) v.mesh.visible = false;
    for (const w of this.wets) w.decal.mesh.visible = false;
    for (const s of this.novas) s.hide();
    for (const s of this.splashes) s.decal.mesh.visible = false;
    for (const s of this.radials) s.sheet.mesh.visible = false;
    this.balls.count = 0; this.hits.length = 0;
  }
  dispose(): void {
    for (const s of this.radials) s.sheet.dispose();
    this.B.dispose(); this.S.dispose(); for (const v of this.vols) v.dispose(); for (const w of this.wets) w.decal.dispose();
    for (const s of this.splashes) s.decal.dispose();
    for (const s of this.novas) s.dispose();
    this.balls.geometry.dispose(); (this.balls.material as THREE.Material).dispose();
  }
}

/**
 * The fight at the main gate (sim gate-fight.ts). Its people are bodies with their own models; gateFightFx poses them:
 *   - the goblin beats at the guard with its own slash, and lies where the maul throws it (bodies-track.ts knockdown)
 *   - the guard is on the ground under it with an arm up, then gets up, limps to his barrel and sits
 *   - the sergeant's maul goes all the way round, as she shows it in her lesson, but the other way: off him, not over him
 * GateFightView adds the barrel, for as long as the guard is there.
 */
import * as THREE from 'three';
import { BS, GATE_FIGHT, barrelSpot, gateBeat, gateSince, gateSwing, gateWho, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { kitModel } from '../world/kit-render';
import { spins } from './bout';
import type { BodyFx } from './fx/infusion';

/** Lengths (s) of the clips he limps and sits in, and where he sits thrown back on the ground and has stood up in the clip of getting up. */
const LIMP_S = 3.5, REST_S = 11.3, RISE = { down: 2.35, up: 6.5 };
/** The barrel's size over the kit's, and how high (u) the guard is raised onto it. */
const BARREL = 0.72, SEAT_UP = 0.1;

export function gateFightFx(w: World, i: number, alpha = 0): BodyFx | null {
  const still: BodyFx = { lift: 0, lean: 0, away: [1, 0], flash: 0 }, swing = gateSwing(w);
  if (swing >= 0 && w.bout?.state[BS.her] === i) return spins((swing + alpha) / 60, -1);
  const who = gateWho(w, i);
  if (!who) return null;
  const since = gateSince(w), t = (since + alpha) / 60, beat = (gateBeat(w) + alpha) / 60, now = (w.clock[0] + alpha) / 60;
  if (who === 'goblin') return since < 0 ? { ...still, move: 'attack2', t: beat } : null;
  const his: BodyFx = { ...still, props: [] };
  if (since < 0 || t < GATE_FIGHT.up) return { ...his, move: 'ward', t: since < 0 ? beat : 0 };
  if (t < GATE_FIGHT.stood) return { ...his, move: 'standup', t: RISE.down + (RISE.up - RISE.down) * ((t - GATE_FIGHT.up) / (GATE_FIGHT.stood - GATE_FIGHT.up)) };
  if (t < GATE_FIGHT.sat) return { ...his, move: 'limp', t: now % LIMP_S };
  return { ...his, lift: SEAT_UP, move: 'rest', t: now % REST_S };
}

export class GateFightView {
  private group = tag(new THREE.Group(), 'bodies');
  private barrel: THREE.Object3D | null = null;

  /** `world`, the kit's root: the barrel is a kit piece, and outside it the haze sweep gives it a shader of its own. why: code/2026-12-26-gate-barrel-in-the-world */
  constructor(private world: THREE.Object3D) { this.group.name = 'gate-fight'; }

  /** Out of the scene while they aren't there. */
  hide(): void { this.group.removeFromParent(); }

  /** `ground` turns a sim point into the scene position of the ground there. */
  sync(w: World, ground: (x: number, y: number) => THREE.Vector3): void {
    if (!this.group.parent) this.world.add(this.group);
    if (!this.barrel && (this.barrel = kitModel('barrel'))) {
      this.barrel.scale.multiplyScalar(BARREL);
      this.group.add(this.barrel);
    }
    this.barrel?.position.copy(ground(...barrelSpot(w.def)));
  }
}

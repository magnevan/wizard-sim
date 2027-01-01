import { MAX_BODIES, MAX_DEVICES, MAX_SEATS, KIND, EL, castHeld, castRule, castSpec, elementOf, plies, type World } from '@wizard-sim/sim';
import type { HeightAt } from './decal';
import { FIRST_TURRET, socketHeight, turretChannels } from './turret';

/**
 * The channels nobody on a seat holds: the turrets' (turret.ts), and the frost and mending of the goblins who cast (sim
 * casters.ts). They are drawn by the wizards' own effects, each in a slot of its own after the seats'.
 */
export const FIRST_CASTER = FIRST_TURRET + MAX_DEVICES;
/** Who has each caster's slot: he keeps it for as long as he holds his spell. */
const slots: number[] = [];
/** Where each caster's slot last blew from: sim x, height, sim y. */
const from: [number, number, number][] = [];
/** The crook of every shaman's staff as last drawn, by body: sim x, height, sim y (view3d/enemy-magic.ts). */
export const crooks = new Map<number, [number, number, number]>();

export function* otherChannels(w: World): Generator<{ slot: number; owner: number; spec: ReturnType<typeof castSpec>; age: number; x: number; y: number; ex: number; ey: number }> {
  yield* turretChannels(w);
  if (!w.magic) return;
  const b = w.bodies, m = w.magic, blows = (i: number): boolean => { const el = elementOf(w, i); return ((el === EL.cold && !plies(w, i)) || el === EL.life) && castHeld(w, i); };
  slots.forEach((i, k) => { if (i >= 0 && (b.kind[i] !== KIND.enemy || !blows(i))) slots[k] = -1; });
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (b.kind[i] !== KIND.enemy || !blows(i)) continue;
    let k = slots.indexOf(i);
    if (k < 0) { k = slots.findIndex((s) => s < 0); if (k < 0) k = slots.length; slots[k] = i; }
    const el = m.el[i], age = m.cast[i] / 60 - (castRule(w, i)?.warns ?? 0);
    if (age > 0) yield { slot: FIRST_CASTER + k, owner: i, spec: castSpec(el), age, x: b.x[i], y: b.y[i], ex: m.cx[i], ey: m.cy[i] };
  }
}

/** Where slot `slot` blows from, t s by the clock: a turret's diamond, or the crook of a caster's staff (once he has stopped, where it was). Sim x, height, sim y. */
export function nozzle(w: World, slot: number, t: number, heightAt: HeightAt): [number, number, number] {
  if (slot < FIRST_CASTER) { const k = slot - FIRST_TURRET, x = w.devices.x[k], y = w.devices.y[k]; return [x, heightAt(x, y) + socketHeight(x, y, t), y]; }
  const k = slot - FIRST_CASTER, i = slots[k] ?? -1;
  if (i < 0) return from[k] ?? [0, 0, 0];
  const x = w.bodies.x[i], y = w.bodies.y[i];
  return (from[k] = crooks.get(i) ?? [x, heightAt(x, y) + 1.4, y]);
}

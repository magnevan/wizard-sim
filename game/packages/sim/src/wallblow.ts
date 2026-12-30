/**
 * What a coated force field does back when its attackers touch it. Kept apart from walls.ts, which holds the state rules and
 * can't reach the hit code. The coat is ammunition: each bite spends some of it, and a spent coat leaves a plain barrier.
 * why: code/2026-12-21-shield-rework
 */
import { metInFight } from './fighting';
import { compile, WALL } from './compile';
import { STRUCT, T } from './config';
import { EL, N_EL, queueFromCounts } from './elements';
import { hit, hitOpts, spellPayload, stored } from './payload';
import { damageWall, spendCoat } from './walls';
import { alive, type World } from './world';

/** The coat's harm: its elements without Life (it heals), Arcane (it resists disruption and doesn't bite) and the Shield rune. */
const HARM = new Uint8Array(N_EL);

/** Does coated field segment k have something to bite with? */
function harmOf(w: World, k: number): boolean {
  const e = w.walls.els;
  let any = false;
  for (let id = 1; id <= N_EL; id++) {
    const n = id === EL.life || id === EL.arcane || id === EL.shield || id === EL.sigil ? 0 : e[k * N_EL + id - 1];
    HARM[id - 1] = n;
    if (n) any = true;
  }
  return any;
}

/** Field segment k bites body i with its coat (its owner's credit) and spends STRUCT.coatBite of it; a spent coat leaves a plain barrier. True if it bit. */
export function coatBite(w: World, k: number, i: number): boolean {
  const wl = w.walls;
  if (wl.type[k] !== WALL.curtain || wl.owner[k] < 0 || !alive(w, i) || !harmOf(w, k)) return false;
  const harm = HARM.slice();
  hit(w, i, stored(harm, 0, 0, 0, 0), { ...hitOpts(spellPayload(compile(queueFromCounts(harm), 'place')), wl.owner[k], STRUCT.fieldBite), shatter: false });
  wl.bit[k] = w.clock[0];
  wl.hp[k] -= STRUCT.coatBite;
  if (wl.hp[k] <= 0) spendCoat(w, k);
  return true;
}

/**
 * A blow, shot or beam on wall k from `by` (a body, or -1): damageWall, and a coated field bites the other side's `by`, at most
 * every half second a segment (a beam lands every tick). An enemy's puts the wall's owner in a fight.
 */
export function batterWall(w: World, k: number, dmg: number, fire: number, px: number, py: number, disrupt: number, by: number, magic: number): void {
  const wl = w.walls;
  if (by >= 0 && k >= 0 && k < wl.type.length && wl.owner[k] >= 0) w.tally?.held(w, -1, wl.owner[k], dmg, 'wall', by);
  if (k >= 0 && k < wl.type.length) metInFight(w, by, wl.owner[k]);
  damageWall(w, k, dmg, fire, px, py, disrupt, magic);
  if (by < 0 || wl.type[k] !== WALL.curtain || wl.owner[k] < 0 || w.bodies.team[by] === w.bodies.team[wl.owner[k]]) return;
  if (w.clock[0] - wl.bit[k] >= T(0.5)) coatBite(w, k, by);
}

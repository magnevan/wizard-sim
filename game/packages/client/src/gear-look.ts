/**
 * The weapons and off hands you choose (sim gear.ts): their pictures, what each is for in words, and what you chose, kept in this browser.
 * why: design/2027-01-02-weapons-you-carry
 */
import { ARM_ELS, EL, LOADOUT_FIRST, MAX_SEATS, N_EL, OFF_HAND, carriesGear, FRONT, elementName, packGear, sayGear, unpackGear, type Loadout, type World } from '@wizard-sim/sim';
import { hudUrl, img } from './hud-style';

export interface GearLook { id: string; name: string; says: string; /** What you give up for it. */ but?: string; /** Harm, speed, reach, width, of 5. */ marks?: readonly [number, number, number, number] }
export const MARKS = ['Harm', 'Speed', 'Reach', 'Width'] as const;

const TWO = 'Takes both hands, so no shield while you hold it.';
/** By the weapon's element. */
export const ARM_LOOK: Record<number, GearLook> = {
  [EL.fire]: { id: 'sword', name: 'Sword', says: 'For getting in close. Blink next to an enemy and your next swing is the heavy one. If it lands, you get most of the Blink back.', marks: [4, 4, 2, 3] },
  [EL.earth]: { id: 'maul', name: 'Maul', says: 'For standing in a crowd. A hit breaks off the blow an enemy is winding up, and the third swing throws everyone around you down.', but: TWO, marks: [5, 1, 3, 4] },
  [EL.cold]: { id: 'spear', name: 'Spear', says: 'For holding a line. It goes through everyone in a row, and the third swing pushes them back.', marks: [3, 3, 4, 2] },
  [EL.ice]: { id: 'bow', name: 'Bow', says: 'For one enemy at a time. Arrows fly over the others to the one you point at, and hit harder as long as you stand still and keep at the same one. Shift + right click pushes away whoever is next to you.', but: TWO, marks: [4, 2, 5, 1] },
  [EL.lightning]: { id: 'whip', name: 'Whip', says: 'For crowds, from a few steps away. Little harm to each, and the third swing jumps on to three more.', marks: [2, 3, 4, 3] },
};
/** By OFF_HAND. */
export const OFF_LOOK: Record<number, GearLook> = {
  [OFF_HAND.none]: { id: '', name: 'Nothing', says: 'Your other hand is empty.' },
  [OFF_HAND.bulwark]: { id: 'bulwark', name: 'Bulwark', says: 'Hold Space to raise it. It stops what comes at your front, and you pay with Concentration. You can swing from behind it, but not cast.' },
  [OFF_HAND.prism]: { id: 'prism', name: 'Prism', says: 'Hold Space to raise it. It stops spells and beams from the front, and you pay with Concentration. Let go and it sends a beam back. Blows and arrows go through it.' },
  [OFF_HAND.hourglass]: { id: 'hourglass', name: 'Hourglass', says: 'Hold Space to stand still and get your runes back twice as fast. It drains Concentration, and runs only in a fight.' },
};
export const OFFS: readonly number[] = [OFF_HAND.bulwark, OFF_HAND.prism, OFF_HAND.hourglass];
export const ARMS_ALL = ARM_ELS;

/** The picture of one (public/hud/w-*.webp). */
export function gearImg(l: GearLook): HTMLImageElement { const i = img('cap'); if (l.id) i.src = hudUrl(`w-${l.id}`); else i.style.display = 'none'; return i; }

/** What a rune in a weapon does, in a few words. */
const RUNE_DOES: Record<number, string> = {
  [EL.water]: 'soaks and pushes them', [EL.cold]: 'slows them, then freezes', [EL.lightning]: 'jumps on to others', [EL.arcane]: 'hits hard and pulls them in', [EL.fire]: 'sets them alight',
  [EL.earth]: 'hits hard and shakes them', [EL.ice]: 'pierces', [EL.steam]: 'scalds and soaks them',
};
export interface RuneIn { el: number; n: number; /** The next swing can pay its share of it. */ paid: boolean; name: string; does: string }
/** The runes in the weapon in seat i's hand. */
export function runesIn(w: World, i: number): RuneIn[] {
  const s = w.seats, out: RuneIn[] = [];
  for (let el = 1; el <= N_EL; el++) {
    const n = s.weaponEls[i * N_EL + el - 1];
    if (!n || !RUNE_DOES[el]) continue;
    const from = el === EL.ice ? [EL.water, EL.cold] : el === EL.steam ? [EL.water, EL.fire] : [el], name = elementName(el) as string;
    out.push({ el, n, paid: from.every((e) => s.runes[i * N_EL + e - 1] >= n * FRONT.infuse), name: name[0].toUpperCase() + name.slice(1), does: RUNE_DOES[el] });
  }
  return out;
}

/** What seat i carries now: in hand, on the back and in the off hand. Null where weapons aren't chosen. */
export function gearNow(w: World, i: number): Loadout | null {
  return carriesGear(w) && w.seats.active[i] && w.seats.weapon[i] && w.gear!.other[i] ? { arm: w.seats.weapon[i], other: w.gear!.other[i], off: w.gear!.off[i] } : null;
}

// ---- what you chose ------------------------------------------------------------------------------

const KEY = 'wizard-sim.weapons';
/** Ticks before a choice the world hasn't taken is said again. */
const AGAIN = 60;
class GearChoice {
  now: Loadout = LOADOUT_FIRST;
  private at = -1; private told: World | null = null;
  constructor() { try { const n = Number(localStorage.getItem(KEY)); if (n > 0) this.now = unpackGear(n); } catch { /* storage blocked: the first choice */ } }
  set(l: Loadout): void { this.now = l; this.at = -1; try { localStorage.setItem(KEY, String(packGear(l))); } catch { /* not kept */ } }
  /** Says it to a world that has another choice for this seat. */
  sync(w: World, seat: number, say: (kind: number, n: number, word: number) => void): void {
    if (!carriesGear(w) || seat >= MAX_SEATS || !w.seats.active[seat]) return;
    const has = w.gear!.pick[seat], t = w.clock[0];
    if (has === packGear(this.now)) { this.at = -1; return; }
    if (w === this.told && this.at >= 0 && t >= this.at && t - this.at < AGAIN) return;
    this.told = w; this.at = t; say(...sayGear(this.now));
  }
}
export const gearChoice = new GearChoice();

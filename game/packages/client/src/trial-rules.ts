/**
 * Trials of other rules as one switch, for the fights room (challenge-panel.ts): the same fight by today's rules or by a trial's.
 * A trial is a set of knobs of the Tune panel and nothing else, so a recording and a report carry it as they do any other tuning.
 * It is on for the fights room and its lobby alone: never saved with the player's own tuning, and put back on leaving them or as a match starts.
 * In a match whoever leads picks one, and it goes to every page with the match's tuning (net/netplay.ts). why: code/2027-01-02-a-trial-goes-with-the-matchs-tuning
 * To add one, add a line to TRIALS. why: design/2026-12-31-a-blink-priced-by-distance
 */
import { findTunable, type Tunable } from '@wizard-sim/sim';
import { NEW_COMBAT, NEW_COMBAT_1, SETS } from './tune/sets';

export interface Trial {
  /** Kept in ratings: never give it to another trial, nor change what `set` does once somebody has rated with it. */
  id: string;
  name: string;
  /** What is different, for who is about to play it. */
  says: string;
  /** Knobs by their id (sim tuning.ts) and what they are turned to. */
  set: Readonly<Record<string, number>>;
}

/** A Blink to charge with. why: design/2026-12-31-a-blink-to-charge-with */
const CHARGE = { 'casting.blinkPerU': 2.5, 'casting.blinkStops': 2, 'casting.blinkCharge': 2, 'casting.blinkBack': 10, 'casting.blinkLock': 1 };
/** Two games with less mobility: getting out of a ring without getting out of the fight, and the same at a slower pace for both sides. why: design/2026-12-31-two-trials-with-less-mobility */
const SHORT = { 'casting.blinkNear': 6, 'casting.blinkPerU': 10, 'structures.hasteMult': 1.4, 'runes.fightFor': 10 };
/** (`charge.to` 0: no distance is right for a leap) */
const SLOWER = {
  'body.walkSpeed': 4.2, 'hunt.step': 4.4, 'enemy.skeleton.charge.to': 0,
  'hunt.run.swarmer': 4.9, 'hunt.run.skeleton': 4.6, 'hunt.run.cultist': 4.6, 'hunt.run.shade': 4.6, 'hunt.run.imp': 4.4, 'hunt.run.bees': 4.3, 'hunt.run.grabber': 4.9,
  'hunt.run.cult-bruiser': 3.3, 'hunt.run.brute': 2.6, 'hunt.run.dead-knight': 2.7, 'hunt.run.carrier': 3.2, 'hunt.run.caster': 4,
  // (those who walk about as fast as you do, or faster)
  'enemy.shade.speed': 3.4, 'enemy.bees.speed': 3.3, 'enemy.wolf.speed': 3.5, 'enemy.grey-wolf.speed': 5.3,
};

const JOIN = { 'hunt.block': 12, 'hunt.big': 2.5, 'hunt.bend': 25, 'enemy.dead-knight.charge.damage': 13, 'enemy.cult-bruiser.charge.damage': 7 };

/** why: design/2027-01-01-runes-through-the-weapon */
const FRONT_LINE = { 'front.arms': 1, 'front.swing': 1, 'front.back': 4, 'front.mend': 4 };
/** Another way for the same arms: they spend the runes they are made with, and your spells stay in your hand. */
const BUILT = { ...FRONT_LINE, 'front.any': 2, 'front.infuse': 0.25, 'front.step': 2.5, 'front.leapBack': 3, 'front.feel': 1, 'front.chain': 1, 'front.gear': 1 };

/** The same, and the Bulwark is held up with Concentration. why: design/2027-01-02-a-shield-for-who-stays */
const PAID = { ...BUILT, 'front.pays': 0.5, 'front.gear': 2 };

/** Weapons and off hands you choose, each with a trick of its own. why: design/2027-01-02-weapons-you-carry */
const CARRIED = { ...PAID, 'front.gear': 3 };

/** why: design/2027-01-02-stronger-placed-spells */
const PLACED = { 'shapes.placeWide': 1.35, 'shapes.patchHit': 1, 'structures.glyphWake': 1 };
type Tuning = Readonly<Record<string, number>>;

export const TODAY: Trial = { id: '', name: "Today's", says: 'The game as it is: a Blink costs 40 at any distance, and only thorns and a roof\'s walls stop it.', set: {} };
export const TRIALS: readonly Trial[] = [
  { id: 'new-combat-casters', name: NEW_COMBAT.name, says: 'Enemies surround you, and the big ones\' charge turns after you for half the harm. Long Blinks cost more, and rock, walls and big enemies stop them; where one lands its elements go off. Each caster has one job: a wall of fire across your way, a frost cloud that comes after you, mending the big ones, a wide glass before the archers, or calling up the dead you have beaten. Extra Cold makes enemies stay slowed for longer, up to 20 seconds.', set: NEW_COMBAT.set },
  { id: 'new-combat', name: `${NEW_COMBAT.name}, casters as before`, says: 'Small ones, archers and big ones surround you, and the big ones\' charge turns after you for half the harm. Long Blinks cost more, and rock, walls and big enemies stop them. A Blink\'s elements go off where you land, harder the farther you came, and each enemy they hit gives 10 Concentration back and keeps you from the next Blink for a second, 4 at most, and slows your walk until then.', set: NEW_COMBAT_1 },
  { id: 'blink-far', name: 'Long Blinks cost more', says: 'A Blink costs 40 up to 12 units and more beyond: 60 at 20 units. One you can\'t pay for costs nothing, and a ghost of you shows how far you could go.', set: { 'casting.blinkPerU': 2.5 } },
  { id: 'blink-stops', name: 'Walls stop Blinks', says: 'Rock, walls and big enemies stop a Blink, small enemies don\'t. A stopped one costs nothing, and a ghost of you shows where you could go.', set: { 'casting.blinkStops': 2 } },
  { id: 'blink-both', name: 'Both', says: 'Long Blinks cost more, and rock, walls and big enemies stop them. A refused one costs nothing, and a ghost of you shows where you could go.', set: { 'casting.blinkPerU': 2.5, 'casting.blinkStops': 2 } },
  { id: 'blink-charge', name: 'Charging Blinks', says: 'As Both, and the elements of a Blink go off where you land, harder the farther you came. Each enemy they hit gives you 10 Concentration back, up to what the Blink cost, and keeps you from the next Blink for a second, 4 at most.', set: CHARGE },
  { id: 'blink-charge-slow', name: 'Charging Blinks, then slow', says: 'As Charging Blinks, and you walk at half speed until you can Blink again. Haste doesn\'t help meanwhile.', set: { ...CHARGE, 'casting.blinkLockPace': 0.5 } },
  { id: 'short-escapes', name: 'Short escapes', says: 'A Blink reaches about 12 units from a full bar and less from a lower one, Haste is 1.4 times instead of 2, and Concentration comes back fast only once you and the enemies haven\'t hit each other for 10 seconds. Enemies are as they are.', set: SHORT },
  { id: 'slower-all', name: 'Slower for everyone', says: 'Short escapes, and you walk a quarter slower, enemies run a quarter slower and skeletons don\'t leap.', set: { ...SHORT, ...SLOWER } },
  { id: 'archers-round', name: 'Archers read a circle', says: 'Archers, shamans and priests aim at where you will be if you go on circling round them. Turn back or stop just before they shoot, and they miss. Fire pots and the ballista aim as today.', set: { 'hunt.round': 1 } },
  { id: 'archers-surround', name: 'Archers surround you', says: 'As Archers read a circle, and archers run to places all the way round you instead of standing side by side. If you run straight on you still leave them behind.', set: { 'hunt.round': 1, 'hunt.ring': 1 } },
  { id: 'small-surround', name: 'Small ones surround you', says: 'The twelve nearest of the small ones after you (goblins, skeletons, cultists, shades, wolves) run to get all the way round you, and close in together once you have no wide way out. The rest make a second ring further off. Rocks and walls count as closed.', set: { 'hunt.block': 12 } },
  { id: 'all-surround', name: 'Everyone surrounds you', says: 'Small ones surround you and Archers surround you, together.', set: { 'hunt.block': 12, 'hunt.round': 1, 'hunt.ring': 1 } },
  { id: 'big-surround', name: 'Big ones join in', says: 'As Small ones surround you. Dead knights and cult bruisers come at you from different sides. Their charge keeps them coming while they get ready, turns a little after you, and doesn\'t carry them on once they are past you, so it mostly strikes. It hurts half as much.', set: JOIN },
  { id: 'front-line', name: 'Sword, maul and shield', says: 'The Flame sword and the maul take their own runes through the blade: tap for a long blow, hold for a wave. Earth through the maul stops a brute\'s slam. You can strike from behind a raised shield, and one that breaks comes back after 4 seconds, sooner whole if you strike.', set: FRONT_LINE },
  { id: 'front-new-combat', name: 'New combat, with sword, maul and shield', says: `As ${NEW_COMBAT.name}, casters as before, and as Sword, maul and shield.`, set: { ...NEW_COMBAT_1, ...FRONT_LINE } },
  { id: 'sword-in-hand', name: 'Runes built into the sword', says: 'You begin each go with a sword of Fire and Lightning in hand. Sigil and other runes on Weapon make one of those runes instead, or a maul with Earth and no Fire. Every hit that lands spends a quarter of each and carries them: Lightning jumps on, Cold goes all round you, Arcane is a long thin cut, Water shoves, Fire burns. Keep swinging and the swings chain: a cut, a cut back, then a slower finisher that hits harder and spends more. What you lack stays out of the hit, and a spin is bare steel. A swing at an enemy just out of reach carries you the last step to him. Your spells are cast as ever. You can strike from behind a raised shield, and one that breaks comes back. With it, Shift + RMB hops back, and again once a blow of yours has landed.', set: BUILT },
  { id: 'sword-new-combat', name: 'New combat, with runes built into the sword', says: `As ${NEW_COMBAT.name}, casters as before, and as Runes built into the sword.`, set: { ...NEW_COMBAT_1, ...BUILT } },
  { id: 'shield-holds', name: 'A sword of your runes, and a shield you hold up', says: 'As Runes built into the sword, and you begin with a shield too, the Bulwark, which runs on your Concentration. Hold Space to raise it. It takes no Binding. It stops blows and arrows from the front and the sides, for half as much Concentration as a ward would take, and does nothing from behind or while lowered. While it is up you hold your ground, so a swing doesn\'t carry you up to anybody, you walk a little slower, and you can swing but not cast or Blink, and Concentration comes back only from swings that land, 8 each (not from a Sweep). It falls when you run out, and can be raised again once you have 30. It has no parry.', set: PAID },
  { id: 'holds-new-combat', name: 'New combat, with a sword of your runes and a shield you hold up', says: `As ${NEW_COMBAT.name}, casters as before, and as A sword of your runes, and a shield you hold up.`, set: { ...NEW_COMBAT_1, ...PAID } },
  { id: 'carried-new-combat', name: 'New combat, with weapons you choose', says: `As ${NEW_COMBAT.name}, casters as before, and you carry two of five weapons and a shield or a talisman, and swap weapons with Tab. They begin as plain steel: Sigil and any runes but Life with Shift + right click infuse the one in hand, and it keeps them until you swap. Every third swing ends in a small burst of the spell those runes would make. No weapon or shield takes a Binding, and none is conjured.`, set: { ...NEW_COMBAT_1, ...CARRIED } },
  { id: 'carried', name: 'Weapons you choose', says: 'You carry two of five weapons and a shield or a talisman, and swap weapons with Tab. They begin as plain steel: Sigil and any runes but Life with Shift + right click infuse the one in hand, and it keeps them until you swap. Every third swing ends in a small burst of the spell those runes would make. Otherwise today\'s rules.', set: CARRIED },
  { id: 'placed', name: 'Stronger placed spells', says: 'Spells you place with Shift + left click land about a third wider, glyphs too, and Fire placed on the ground hits twice as hard as it lands. A glyph of Arcane with another element in it goes off under anybody, not only under who holds magic. Caltrops, steam clouds and healing springs are as they were.', set: PLACED },
  { id: 'placed-new-combat', name: 'New combat, with stronger placed spells', says: `As ${NEW_COMBAT.name}, and as Stronger placed spells.`, set: { ...NEW_COMBAT.set, ...PLACED } },
];
/** Every knob a trial turns. */
const KNOBS = [...new Set(TRIALS.flatMap((t) => Object.keys(t.set)))];

export const trialNamed = (id: string): Trial | undefined => TRIALS.find((t) => t.id === id);

/** What the Tune panel's sets of changes turn beside a trial's knobs. */
const BESIDE = [...new Set(SETS.flatMap((s) => Object.keys(s.set)))].filter((id) => !KNOBS.includes(id));

/** The rules that are on: TODAY, a trial (also where the Tune panel turned the same knobs), or null where those knobs stand otherwise or one of the panel's sets changes more. */
export const rulesOn = (): Trial | null => among((k) => k.get());
/** The same of a tuning that need not be on. */
export const rulesIn = (map: Tuning): Trial | null => among((k) => map[k.id] ?? k.def);
/** (asked in every frame, so the knobs are looked up once) */
let knobs: { of: Tunable[]; beside: Tunable[] } | null = null;
function among(at: (k: Tunable) => number): Trial | null {
  knobs ??= { of: KNOBS.map((id) => findTunable(id)!), beside: BESIDE.map((id) => findTunable(id)!) };
  if (knobs.beside.some((k) => at(k) !== k.def)) return null;
  const now = knobs.of.map((k) => [k.id, k.def, at(k)] as const);
  return [TODAY, ...TRIALS].find((t) => now.every(([id, def, v]) => v === (t.set[id] ?? def))) ?? null;
}

/** The tuning `own` under a trial's rules, as playBy would leave it. */
export function ruledBy(own: Tuning, t: Trial): Record<string, number> {
  const out = { ...own };
  for (const id of [...KNOBS, ...BESIDE]) delete out[id];
  return { ...out, ...t.set };
}
/** `own` was under a trial as `was`, and then the host turned it to `now`: what is their own of that. A knob that stands as the trial had it is as it was before, but for a tuning all emptied (the Tune panel's Reset all). */
export function ownAfter(own: Tuning, was: Tuning, now: Tuning): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of new Set([...Object.keys(own), ...Object.keys(was), ...Object.keys(now)])) { const v = now[id] === was[id] ? own[id] : now[id]; if (v !== undefined) out[id] = v; }
  return out;
}

/** The knobs the switch has turned: what each was before, and what it was turned to. */
const held = new Map<string, { was: number; now: number }>();

/** Turns every knob a trial has to this one's value, or back to the game's own, and the panel's sets off, so that the rating is filed under these rules. Other knobs stay as they are. */
export function playBy(t: Trial): void {
  dropTrial();
  for (const id of [...KNOBS, ...BESIDE]) {
    const k = findTunable(id)!, was = k.get(), now = t.set[id] ?? k.def;
    if (was !== now) { held.set(id, { was, now }); k.set(now); }
  }
}

/** Puts back what the switch turned, but for a knob the player has turned since. True: something was. */
export function dropTrial(): boolean {
  const had = held.size > 0;
  for (const [id, h] of held) { const k = findTunable(id)!; if (k.get() === h.now) k.set(h.was); }
  held.clear();
  return had;
}

/** A tuning without the switch's part in it: what the player's own is (tune-io.ts saves that). */
export function withoutTrial(map: Readonly<Record<string, number>>): Record<string, number> {
  const out = { ...map };
  for (const [id, h] of held) {
    const def = findTunable(id)!.def;
    if ((map[id] ?? def) !== h.now) continue;
    if (h.was === def) delete out[id]; else out[id] = h.was;
  }
  return out;
}

/**
 * What a wide land is about: one trouble with one cause, and everybody met there has to do with it. Dealt from the land's seed.
 *
 * The cause is a camp on a track, or the dark town. The village nearest to it has it worst; any other village is at peace, and its people know
 * where the trouble is. Fights and signs of it lie thick by the cause and thin out away from it, and the farthest part of the land is quiet,
 * but for one odd thing that has nothing to do with any of it.
 * It is a model to build by, not a rule. why: design/2026-12-28-every-place-has-a-reason, code/2026-12-28-a-lands-story-as-data
 */

import { FURROW_TROUBLE } from './furrow-land.mjs';
import { OATH_TROUBLE } from './oath-land.mjs';
import { BELL_TROUBLE } from './bell-land.mjs';

/**
 * `cause`: the place it comes from; `tracks`: the stops off the roads, the cause first if it is one; `hub`: what the village nearest to it is;
 * `must`: the stop without which it isn't this trouble: laid first, and a land with no room for it has another trouble of the same people;
 * `odd`: what the odd find can be here, if not any; `roads`: who else is about, the ones that tell the most first; `people`: whose signs lie by the roads; `often`: how much oftener than the others it is dealt;
 * `land`: the only kind of land (lands.mjs) that has it; `green`: only the green country does, which is of no kind.
 */
export const TROUBLES = {
  // the town left its lamps burning on the animals' night, and a white stag took everybody's shadow. Goblins robbed the inn that same night, and have the antlers
  lamps: { cause: 'town', tracks: ['camp', 'oldstones'], hub: 'village', people: 'goblins', often: 3, roads: ['ambush', 'cutters', 'toll', 'overlook', 'bridge', 'callers', 'crossfire', 'carried', 'brawl'], odd: ['vigil', 'hold', 'doorkeepers', 'apiary'] },
  // a goblin gang helps itself to everything round its camp, and always knows where people have hidden it. (No toll gate of theirs: the gate here is Morten's, whom region-scene.mjs stands by the road)
  chief: { cause: 'camp', tracks: ['camp'], hub: 'village', people: 'goblins', must: 'potmakers', roads: ['potmakers', 'bridge', 'brawl', 'cutters', 'overlook', 'carried', 'callers', 'drill', 'ambush', 'patrol'] },
  // a captain made up a goblin army in his letters. A fox dropped one in the snow, the goblins read it out, and are doing as it says: so they are at his gate with a wagon of ice (only high up, where there is snow for it)
  war: { cause: 'fort', tracks: ['fort'], hub: 'village', people: 'goblins', land: 'pass', must: 'drill', often: 6, roads: ['drill', 'straw', 'waterhole', 'potmakers', 'overlook', 'bridge', 'callers', 'patrol', 'crossfire', 'ambush', 'cutters'] },
  // the academy's wizard was left here alone and nobody answered his letters, so he teaches goblins to cast, and pays for it with the crystal that holds the hill together (only in the chalk, where there is a mine)
  class: { cause: 'mine', tracks: ['mine', 'camp'], hub: 'village', people: 'goblins', land: 'chalk', must: 'waterclass', often: 6, roads: ['waterclass', 'coldclass', 'toll', 'cliff', 'overlook', 'callers', 'brawl', 'ambush', 'carried', 'crossfire'] },
  // goblins have settled where nobody claimed the land, keep bees and fell trees, and want no neighbours
  settlers: { cause: 'camp', tracks: ['camp'], hub: 'village', people: 'goblins', must: 'apiary', roads: ['apiary', 'cutters', 'potmakers', 'brawl', 'toll', 'bridge', 'callers', 'patrol', 'overlook', 'drill'] },
  // an old gate opens only for whoever stays by its stone, and the goblins who couldn't open it want what is behind it
  gate: { cause: 'camp', tracks: ['camp'], hub: 'village', people: 'goblins', must: 'hold', roads: ['hold', 'callers', 'crossfire', 'cutters', 'overlook', 'bridge', 'toll', 'drill', 'ambush', 'brawl'] },
  // somebody has opened the old burying ground, and the dead walk out of it down to the village
  graves: { cause: 'barrow', tracks: ['barrow'], hub: 'besieged', people: 'dead', must: 'diggers', roads: ['diggers', 'march', 'hut', 'barricade', 'vigil', 'laststand', 'runaways', 'doorkeepers', 'stones'] },
  // the dead have come out of the hills, and the goblins who held these roads are leaving with whatever they can carry
  flight: { cause: 'barrow', tracks: ['barrow'], hub: 'besieged', people: 'dead', must: 'runaways', roads: ['runaways', 'laststand', 'hut', 'march', 'barricade', 'diggers', 'vigil', 'stones', 'doorkeepers'] },
  // goblins carry off whoever travels here, for a man at the old stones who needs bodies to raise. (No other dead here than his, and no lonely house: the two in it look like two of the story's people)
  taking: { cause: 'barrow', tracks: ['barrow', 'camp'], hub: 'besieged', people: 'dead', must: 'carried', roads: ['carried', 'diggers', 'brawl', 'march', 'cutters', 'bridge', 'barricade', 'ambush'], odd: ['hold', 'apiary'] },
  // the sun cult thinks the sun is going out and has dug up a spare: an old Fire well that was buried on purpose. Whoever comes by is handed a spade
  cult: { cause: 'pit', tracks: ['pit'], hub: 'taken', people: 'cult', must: 'pickets', often: 2, roads: ['pickets', 'haulers', 'procession', 'circle'] },
  // goblins catch people on the roads and sell them to the sun cult, who need hands
  bargain: { cause: 'dig', tracks: ['dig', 'camp'], hub: 'taken', people: 'cult', must: 'captives', roads: ['captives', 'carried', 'haulers', 'brawl', 'pickets', 'ambush', 'procession', 'bridge', 'cutters'] },
  // the dead walk here, and the sun cult has come to burn them. Whoever they meet is asked which of the two they are
  burning: { cause: 'dig', tracks: ['dig', 'barrow'], hub: 'taken', people: 'cult', must: 'pyre', roads: ['pyre', 'pickets', 'march', 'circle', 'diggers', 'procession', 'hut', 'haulers'] },
  // an ox follows his stolen bell along the roads, and a forest comes up behind him (furrow-land.mjs).
  furrow: FURROW_TROUBLE,
  // robbers rent the drowned houses of a village on a lake's floor, and goblins carry everybody's beds down to them (only in the green country, whose lake it is). It and those after it are last, as every new one has to be: each trouble before keeps the number the seed deals it
  lake: { cause: 'lake', tracks: ['lake'], hub: 'village', people: 'goblins', green: true, must: 'oldden', often: 3, roads: ['bedbearers', 'carried', 'oldden', 'bridge', 'cutters', 'overlook', 'callers', 'crossfire', 'ambush', 'brawl', 'potmakers'] },
  // seven knights stood where their stones lay, until a man took the stones for a road; and nobody keeps their dead king in his hill any more (oath-land.mjs)
  oath: OATH_TROUBLE,
  // a chain that a troll comes to when it is knocked on, and goblins who found out how to use him (bell-land.mjs)
  bell: BELL_TROUBLE,
};

/** The odd find: old things that keep to themselves, for a land whose trouble they are no part of. One is dealt. */
export const ODD = ['vigil', 'stones', 'hold', 'doorkeepers', 'apiary'];

/** Small signs of a trouble, that lie by the roads near where it comes from: [piece, u of ground it takes, u from the road]. */
export const SIGNS = {
  goblins: [['dress.stolen-sacks', 1.2, 5], ['dress.gnawed-bones', 1, 4.6], ['dress.broken-wheel', 1.2, 4.8], ['dress.toppled-chair', 1, 5.2], ['dress.cold-fire-ring', 1.4, 6], ['dress.spilled-barrow', 1.6, 5]],
  dead: [['dress.open-grave', 2.7, 7], ['dress.headstone-broken', 0.8, 5.4], ['dress.earth-heap-small', 1.2, 5.4], ['dress.cracked-pot', 0.8, 4.6], ['dress.open-grave', 2.7, 7.4], ['dress.broken-wheel', 1.2, 4.8]],
  cult: [['dress.sun-banner', 1, 5], ['dress.candle-crate', 1, 4.8], ['dress.quarry-block-pair', 1.8, 5.6], ['dress.sun-banner', 1, 5.4], ['dress.hand-lanterns', 0.8, 4.6], ['dress.quarry-block-cube', 1.4, 5.4]],
};

/** The troubles in the order a land of this kind (lands.mjs) would have them: the first that its ground has room for is its own. */
export function dealTroubles(rnd, land) {
  return Object.entries(TROUBLES).map(([name, t]) => ({ name, ...t, by: rnd() ** (1 / (t.often ?? 1)) })).filter((t) => (!t.land || t.land === land) && !(t.green && land)).sort((a, b) => b.by - a.by);
}

/** Shares of the way from the cause to the farthest point of any road: where the trouble ends, and where the odd find can lie. */
export const REACH = 0.68, ODD_FROM = 0.72;
/** How far from the cause, as a share, the k-th of n who belong to the trouble would be: close together near it, and further apart away from it. */
export const farFor = (k, n) => REACH * ((k + 0.6) / n) ** 1.15;

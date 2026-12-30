/**
 * What a road through generated land is about: one thing that went wrong there, and who is on the road because of it.
 *
 * PLACES says what ground each stop needs; places.mjs lays it there, and the game's trip-stops.ts says who stands in it and what they
 * do. ROADS are the ones the game has. Any other seed is dealt one (`deal`), so a new road is a seed and nothing else.
 *
 * The stories are the generator's own, to make sense of who stands where. None of them is the game's canon (docs/campaign/canon.md).
 */

import { FURROW_PLACES } from './furrow-land.mjs';
import { OATH_PLACES } from './oath-land.mjs';
import { BELL_PLACES } from './bell-land.mjs';

/** `on`: the road itself, the verge up the screen from it (`off` u), the head of a slope on it, the track through the country inside its bend, or its end. `r`: u of ground it takes. */
export const PLACES = {
  cutters: { on: 'verge', r: 15, off: 9 }, diggers: { on: 'verge', r: 17, off: 11 }, captives: { on: 'verge', r: 16, off: 11 }, callers: { on: 'verge', r: 15, off: 10 }, brawl: { on: 'verge', r: 16, off: 11 }, hut: { on: 'verge', r: 17, off: 12 },
  ambush: { on: 'road', r: 27 }, toll: { on: 'road', r: 21 }, march: { on: 'road', r: 24 }, procession: { on: 'road', r: 24 }, runaways: { on: 'road', r: 24 }, carried: { on: 'road', r: 22 }, bedbearers: { on: 'road', r: 24 }, stones: { on: 'road', r: 27 }, laststand: { on: 'road', r: 24 }, barricade: { on: 'road', r: 27 }, pickets: { on: 'road', r: 20 }, town: { on: 'road', r: 38 },
  hold: { on: 'verge', r: 20, off: 13 }, drill: { on: 'verge', r: 17, off: 11 }, straw: { on: 'verge', r: 18, off: 13 }, waterhole: { on: 'verge', r: 16, off: 11 }, oldden: { on: 'verge', r: 19, off: 14 }, potmakers: { on: 'verge', r: 16, off: 11 }, apiary: { on: 'verge', r: 16, off: 11 }, vigil: { on: 'verge', r: 16, off: 11 }, circle: { on: 'verge', r: 17, off: 11 }, pyre: { on: 'verge', r: 16, off: 11 },
  crossfire: { on: 'road', r: 24 }, patrol: { on: 'road', r: 24 }, doorkeepers: { on: 'road', r: 22 },
  waterclass: { on: 'verge', r: 18, off: 13 }, coldclass: { on: 'verge', r: 18, off: 13 }, cliff: { on: 'road', r: 22 },
  bridge: { on: 'bridge', r: 18 }, // (on wide lands only: the roads cross no water)
  ...FURROW_PLACES, // (the long furrow's, on wide lands only)
  ...BELL_PLACES, // (the supper bell's, the same)
  ...OATH_PLACES, // (the oath's, the same)
  overlook: { on: 'slope', r: 16 }, haulers: { on: 'slope', r: 16 },
  camp: { on: 'track', r: 19 }, barrow: { on: 'track', r: 24 }, oldstones: { on: 'track', r: 26 }, fort: { on: 'track', r: 40 }, mine: { on: 'track', r: 46 }, lake: { on: 'track', r: 66 }, dig: { on: 'track', r: 21 }, pit: { on: 'track', r: 32 },
  village: { on: 'end', r: 58 }, besieged: { on: 'end', r: 58 }, taken: { on: 'end', r: 58 }, calm: { on: 'end', r: 58 }, calm2: { on: 'end', r: 58 }, // (the last two on wide lands only)
};

/** Each story: what went wrong, and who can be there for it, by where along the road they wait. One of each is dealt. */
export const STORIES = {
  // the town's lamps went out, the wagons go another way, and goblins pick over what is left
  lamps: { first: ['cutters', 'callers'], then: ['toll', 'ambush', 'overlook'], late: ['town'], track: ['camp'], end: ['village'] },
  // a goblin chief has taken the road over the rise for his own, and whoever uses it pays
  chief: { first: ['callers', 'cutters'], then: ['toll', 'brawl'], late: ['overlook'], track: ['camp'], end: ['village'] },
  // somebody has opened the old burying ground, and the dead walk out of it down to the village
  graves: { first: ['diggers'], then: ['march', 'overlook'], late: ['barricade'], track: ['barrow'], end: ['besieged'] },
  // the sun cult has found a power source in the woods. They dig, and take whoever comes by to help
  cult: { first: ['pickets', 'captives'], then: ['captives', 'procession', 'pickets'], late: ['haulers'], track: ['dig'], end: ['taken'] },
  // goblins catch people on the road and sell them to the sun cult, who need hands
  bargain: { first: ['brawl'], then: ['captives', 'ambush'], late: ['procession'], track: ['camp', 'dig'], end: ['taken'] },
  // the dead have come out of the hills, and the goblins who held this road are leaving it with whatever they can carry
  flight: { first: ['runaways'], then: ['hut', 'laststand'], late: ['laststand', 'hut', 'barricade'], track: ['barrow'], end: ['besieged'] },
  // the goblins are getting ready for a war, and try themselves on the soldiers who still walk this road
  war: { first: ['drill', 'potmakers'], then: ['patrol', 'crossfire', 'toll'], late: ['overlook', 'crossfire'], track: ['camp'], end: ['village'] },
  // knights were buried along the road to keep it, and have begun to keep it again, against everybody
  oath: { first: ['vigil', 'diggers'], then: ['doorkeepers', 'march'], late: ['hut', 'barricade'], track: ['barrow'], end: ['besieged'] },
  // the dead walk here, and the sun cult has come to burn them. Whoever they meet on the way is asked which of the two they are
  burning: { first: ['pyre', 'pickets'], then: ['circle', 'procession'], late: ['haulers', 'pyre'], track: ['dig', 'barrow'], end: ['taken', 'besieged'] },
  // goblins have settled along a road that nobody claimed, keep bees and fell trees, and want no neighbours
  settlers: { first: ['apiary', 'cutters'], then: ['brawl', 'potmakers', 'callers'], late: ['toll', 'apiary'], track: ['camp'], end: ['village'] },
  // the old ring on this road was built to keep something in, and it still closes on whoever stands in it
  ring: { first: ['diggers', 'vigil'], then: ['stones'], late: ['barricade', 'march'], track: ['barrow'], end: ['besieged'] },
  // an old gate on this road opens only for whoever stays by its stone, and the goblins who couldn't open it want what is behind it
  gate: { first: ['cutters', 'callers'], then: ['hold'], late: ['crossfire', 'overlook'], track: ['camp'], end: ['village'] },
  // goblins carry off whoever travels here, for a man at the old stones who needs bodies to raise
  taking: { first: ['carried'], then: ['cutters', 'brawl'], late: ['barricade'], track: ['barrow'], end: ['besieged'] },
};

/**
 * The game's roads by the name of their room: the land's seed, its stops with how far along the road each lies (a share of it), and the
 * track through the country inside the bend with the stop on it: `from` and `to` where it leaves the road and meets it again (shares),
 * the stop `along` of the way, and `down` the way along where its ramp lies if it needs one. With no stops, they are dealt from the story. `merchant`: which clearing a merchant camps in, if any.
 */
export const ROADS = {
  trip: { seed: 'trip 23', story: 'lamps', stops: { cutters: 0.21, ambush: 0.46, town: 0.69, village: 1 }, back: { stop: 'camp', from: 0.12, to: 0.542, along: 0.42, down: 0.68 } },
  trip2: { seed: 'trip 28', story: 'graves' },
  trip3: { seed: 'trip 30', story: 'cult', merchant: 0 },
  trip4: { seed: 'trip 24', story: 'chief', merchant: 1 },
  trip5: { seed: 'trip 37', story: 'flight' },
  trip6: { seed: 'trip 2', story: 'bargain' },
};

/** What a seed's road is about: a story, and one of each it has. `rnd` is the land's own dice. */
export function deal(rnd, story) {
  const pick = (of) => of[Math.floor(rnd() * of.length)], name = story ?? pick(Object.keys(STORIES)), s = STORIES[name], stops = {};
  // (never the same one twice)
  for (const [part, share] of [['first', 0.2], ['then', 0.45], ['late', 0.7]]) stops[pick(s[part].filter((id) => !(id in stops)))] = share + (rnd() - 0.5) * 0.05;
  stops[pick(s.end)] = 1;
  return { story: name, stops, back: { stop: pick(s.track) } };
}

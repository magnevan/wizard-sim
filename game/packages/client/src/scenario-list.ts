/**
 * The scenario list as plain data, with no imports, so the landing page (landing.ts) can show it without loading the
 * sim. scenarios.ts adds what needs the sim (which scenarios are playable, the URL, checkpoints) and re-exports these.
 */

export interface Scenario {
  id: string;
  name: string;
  /** One line for the menu. */
  blurb: string;
  room: string;
  /** campaign: a chapter (it has checkpoints, and is saved as you pass them); sandbox: dev and tests. */
  kind: 'campaign' | 'sandbox';
  /** The line on its picture card in the lobby (lobby-page.ts; the picture is assets/lobby/<id>.webp). Without one it's under More places. */
  card?: string;
  key?: string;
  /** Reachable by URL (scripts, the Sound Lab, the old courtyard's gates) but not offered in the menu or on the landing page. */
  hidden?: boolean;
}

/** The scenarios the game offers, in menu order. */
export const SCENARIOS: readonly Scenario[] = [
  { id: 'opening', name: 'The opening', blurb: 'Graduation day at the academy, and the day everything breaks: from the start court to the battery with no loading on the way.', card: 'Graduation day at the academy, and the day everything breaks.', room: 'opening', kind: 'campaign' },
  { id: 'practice', name: 'The practice ground', blurb: 'The sandbox in 3D: three practice dummies, a platform and a dais, the tuning panel (F2).', card: 'Three dummies and every rune, to try things out.', room: 'practice', kind: 'sandbox', key: '1' },
  { id: 'survive', name: 'Survive', blurb: 'Endless waves in an empty well town split by a river: hold where the altars rise, take a power-up between waves, and see how far you get.', room: 'crossing', kind: 'sandbox' },
  { id: 'drum', name: 'The practice drum', blurb: 'The opening\'s yard: straw goblins on a brass drum to learn on, the drum to stop once it breaks loose, and the sergeant\'s maul to hop.', card: 'Hit the straw, stop the drum when it breaks loose, then hop the sergeant\'s blow.', room: 'drum', kind: 'sandbox' },
  { id: 'flame', name: 'Guard the flame', blurb: 'The ward line in grey: steady the pylon\'s well for Shield, cross under volleys behind your own glass, then guard the burning cart.', room: 'flame', kind: 'sandbox' },
  { id: 'ice', name: 'Your own ice', blurb: 'The harbor in grey: hold the quay while goblins walk in over the frozen bay, take Cold, then lay your own ice over open water to the islet.', room: 'ice', kind: 'sandbox' },
  { id: 'portals', name: 'Glass and portals', blurb: 'Magic that goblins hold: a shaman behind his glass, one hauling a portal open, then two holding a wide one. One Arcane hit undoes it.', room: 'portals', kind: 'sandbox' },
  { id: 'foes', name: 'New enemies', blurb: 'The dead and the sun cult: six in a row, where each fights only once you come near or strike it, then the cult, then the dead. Or start at the goblins with a job: a war drum, a wheel bearer, fire pots, a drummer and a bolt carrier, one at a time and then together. Or at the packs: five whole groups, one after the other, with the runes you have on the roads.', room: 'foes', kind: 'sandbox' },
  { id: 'lengths', name: 'One fight, three lengths', blurb: 'The goblins\' toll gate as a short, a standard and a long fight, one after another. After each it says how long it took, the health you lost and how few runes you were down to.', room: 'lengths', kind: 'sandbox' },
  { id: 'challenge', name: 'Fights to rate', blurb: 'One made fight at a time: say how hard it looks, fight it, then say how hard and how much fun it was. Only then does it show what its builder had guessed. Your answers and a recording of that fight are sent along.', card: 'Fight, rate it, and see what its builder had guessed.', room: 'challenge', kind: 'sandbox' },
  { id: 'barrow', name: 'A barrow, in plain blocks', blurb: 'Fighting indoors, tried in plain blocks: four fights in close rooms, where walls stop all magic and Blink too, the dead climb out of the wall behind you, and the last hall shuts until it is won.', card: 'Close rooms, the dead in the walls, and a hall that shuts.', room: 'barrow', kind: 'sandbox' },
  { id: 'wilds', name: 'A camp in the wilds', blurb: 'A trial: a goblin camp cut out of a generated land. Woodcutters by the road, a palisade with two ways in, and everybody busy until they notice you.', room: 'wilds', kind: 'sandbox' },
  { id: 'wide', name: 'A wide land nobody has walked', blurb: 'A whole land made from a seed: several roads, villages, rivers and camps, and open country between them. A new one each time, and no telling where the trouble is.', card: 'Villages, rivers, camps and open country, new each time. Go where you like.', room: 'land', kind: 'sandbox' },
  { id: 'land', name: 'A road nobody has walked', blurb: 'A land made from a seed: a new one each time. Nobody knows what is on the road, not even whoever built the game.', card: 'A new land each time. Nobody knows what is on the road.', room: 'land', kind: 'sandbox' },
  { id: 'trip', name: 'A trip through the wilds', blurb: 'A trial: a long road through generated land, alone or with friends. Woodcutters, a cart left on the road, a camp in the woods you may pass by, a town that wakes at dusk, and a village at the end.', room: 'trip', kind: 'sandbox' },
  { id: 'trip2', name: 'The second road through the wilds', blurb: 'A trial: another generated land with its own trouble. What waits along the road is yours to find out.', room: 'trip2', kind: 'sandbox' },
  { id: 'trip3', name: 'The third road through the wilds', blurb: 'A trial: another generated land with its own trouble. What waits along the road is yours to find out.', card: 'A road through the wilds, and somebody else who wants it.', room: 'trip3', kind: 'sandbox' },
  { id: 'trip4', name: 'The fourth road through the wilds', blurb: 'A trial: another generated land with its own trouble. What waits along the road is yours to find out.', card: 'A road through the wilds, with goblins on it.', room: 'trip4', kind: 'sandbox' },
  { id: 'trip5', name: 'The fifth road through the wilds', blurb: 'A trial: another generated land with its own trouble. What waits along the road is yours to find out.', room: 'trip5', kind: 'sandbox' },
  { id: 'trip6', name: 'The sixth road through the wilds', blurb: 'A trial: another generated land with its own trouble. What waits along the road is yours to find out.', room: 'trip6', kind: 'sandbox' },
  { id: 'buildings', name: 'The buildings yard', blurb: 'A building made in the map editor, standing in the game: walk round it and up its porch steps.', room: 'buildings', kind: 'sandbox' },
  { id: 'court', name: 'The old courtyard', blurb: 'The academy\'s central court and its great armillary: the hub every road leaves from.', room: 'court', kind: 'sandbox', hidden: true },
  { id: 'infirmary', name: 'The opening: the infirmary', blurb: 'Outside the main gate on the battery road: the wounded under tents round a failing well (grey-box).', room: 'infirmary', kind: 'sandbox', hidden: true },
  { id: 'district', name: 'The opening: the grey walk', blurb: 'The whole opening district as grey boxes, to walk the hour end to end: every stop at its place and height, joined by roads and flights.', room: 'district', kind: 'sandbox', hidden: true },
];

/** The scenarios that are a land nobody has walked, a road or a wide one (lands.ts rolls which), and the ids of the lands themselves: those of the wide ones begin with `landb1`, which the dealer gives no road. */
export const ANY_LAND = 'land', ANY_WIDE = 'wide';
export const rolls = (id: string | null | undefined): boolean => id === ANY_LAND || id === ANY_WIDE;
export const isLand = (id: string | null | undefined): boolean => /^land[0-9a-f]{8}$/.test(id ?? '');
export const isWide = (id: string | null | undefined): boolean => isLand(id) && id!.startsWith('landb1');
/** The scenario with this id, or that plays in this room: one of the list, or a dealt land. */
export const scenarioNamed = (id: string | null | undefined): Scenario | undefined => (isLand(id) ? { ...SCENARIOS.find((s) => s.id === (isWide(id) ? ANY_WIDE : ANY_LAND))!, id: id!, room: id! } : SCENARIOS.find((s) => s.id === id));

/** The scenarios the menu and the landing page offer. */
export const OFFERED: readonly Scenario[] = SCENARIOS.filter((s) => !s.hidden);

/** The starts part-way of a road whose stops aren't told (sim trip.ts ROAD_MODE). */
const ROAD_PARTS = [{ id: 'part', name: 'Part of the way along' }, { id: 'far', name: 'Most of the way along' }, { id: 'end', name: 'The last of the road' }] as const;
/**
 * Where a scenario can be started part-way, for the landing page (which can't load the sim): the checkpoints after its
 * first, as ?at= ids. test/menu.test.ts holds these to the sim's own (scenarios.ts checkpointsOf).
 */
export const CHECKPOINT_NAMES: Readonly<Record<string, readonly { id: string; name: string }[]>> = {
  ice: [{ id: 'cold', name: 'Take Cold' }, { id: 'gap', name: 'The gap in the causeway' }],
  portals: [{ id: 'portal', name: 'A portal, held by one' }, { id: 'wide', name: 'A wide portal, held by two' }, { id: 'fire', name: 'A caster of Fire' }, { id: 'cold', name: 'A caster of Cold' }, { id: 'life', name: 'A caster of Life' }, { id: 'shield', name: 'A caster of Shield' }],
  foes: [{ id: 'cult', name: 'The sun cult' }, { id: 'dead', name: 'The dead' }, { id: 'horn', name: 'Goblins: the war drum' }, { id: 'wheel', name: 'Goblins: the wheel bearer' }, { id: 'pots', name: 'Goblins: the fire pots' }, { id: 'drum', name: 'Goblins: the drummer' }, { id: 'bolt', name: 'Goblins: the bolt carrier' }, { id: 'rider', name: 'Goblins: the brute with a rider' }, { id: 'bees', name: 'Goblins: the beekeeper' }, { id: 'band', name: 'Goblins: all of them together' }, { id: 'line', name: 'A pack: archers behind wheels' }, { id: 'camp', name: 'A pack: a camp as on the roads' }, { id: 'mender', name: 'A pack: the brute they keep on his feet' }, { id: 'chase', name: 'A pack: the drummer and the grabbers' }, { id: 'pincer', name: 'A pack: archers ahead, grabbers behind' }, { id: 'ahead', name: 'Ten enemies, all from one side' }, { id: 'round', name: 'The same ten, all round you' }, { id: 'bunch', name: 'Six archers, close together' }, { id: 'apart', name: 'The same six, spread out' }, { id: 'swarm', name: 'Two dozen goblins, half from each side' }],
  barrow: [{ id: 'gallery', name: 'The gallery' }, { id: 'hall', name: 'The hall that shuts' }],
  lengths: [{ id: 'standard', name: 'The standard fight' }, { id: 'long', name: 'The long fight' }],
  wilds: [{ id: 'camp', name: 'The track down to the camp' }],
  trip: [{ id: 'cutters', name: 'The woodcutters' }, { id: 'camp', name: 'The camp in the woods' }, { id: 'ambush', name: 'The cart on the road' }, { id: 'town', name: 'The shadow town' }, { id: 'village', name: 'The last of the road' }],
  trip2: ROAD_PARTS,
  trip3: ROAD_PARTS,
  trip4: ROAD_PARTS,
  trip5: ROAD_PARTS,
  trip6: ROAD_PARTS,
  opening: [
    { id: 'courtyard', name: 'The courtyard' }, { id: 'yard', name: 'The drill yard' }, { id: 'infirmary', name: 'The infirmary' },
    { id: 'infirmary-free', name: 'The infirmary: the well cut free' }, { id: 'infirmary-lit', name: 'The infirmary: every line relit' },
    { id: 'ambush', name: 'The lawn below the battery: the ambush' },
    { id: 'battery', name: 'The battery: arriving at its south gate' },
    { id: 'battery-well-failing', name: 'The battery: the crystal failing' }, { id: 'battery-burst', name: 'The battery: the crystal bursting' }, { id: 'battery-repair', name: 'The battery: the repair' }, { id: 'shield', name: 'The shield fight: the dark pylon past the bridge' }, { id: 'water', name: 'The dry basin: the dead well below the wall' }, { id: 'yard-fire', name: 'The guards\' yard on fire' }, { id: 'gate', name: 'The main gate: the last fire in the yard is out' }, { id: 'harbor', name: 'The harbor: the frozen bay' }, { id: 'lighthouse', name: 'The harbor: the way to the lighthouse' }, { id: 'floes', name: 'The harbor: the goblins on the floes' }, { id: 'quarry', name: 'The quarry: the haul road up from the harbor' }, { id: 'bend', name: 'The bend above the quarry: the hammer has stopped' }, { id: 'court', name: 'The court: a ring off its track' }, { id: 'end', name: 'The way back: the last fight won' },
    { id: 'freeplay', name: 'Free play: everything unlocked' },
  ],
};

/** The menu's groups, in order. */
export const KINDS: readonly { kind: Scenario['kind']; title: string }[] = [
  { kind: 'campaign', title: 'Campaign' }, { kind: 'sandbox', title: 'Sandbox and tests' },
];

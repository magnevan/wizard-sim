import FINISHED from './land-stories.json';

/**
 * The scenario list as plain data, importing nothing but data, so the landing page (landing.ts) can show it without loading the
 * sim. scenarios.ts adds what needs the sim (which scenarios are playable, the URL, checkpoints) and re-exports these.
 */

export interface Scenario {
  id: string;
  name: string;
  /** One line for the menu: at most 80 letters (test/menu.test.ts), so the whole list stays short. */
  blurb: string;
  room: string;
  /**
   * Its group in the list (GROUPS). campaign: a chapter (it has checkpoints, and is saved as you pass them); place: the
   * rest of the game; story: one story, on a wide land that tells it (LAND_STORIES); test: a room made to try one thing. A test goes `hidden` once the game has what it tried.
   */
  kind: 'campaign' | 'place' | 'story' | 'test';
  /** The line on its picture card in the lobby (lobby-page.ts; the picture is assets/lobby/<id>.webp). Without one it's under More places. */
  card?: string;
  key?: string;
  /** Reachable by URL (scripts, links, the old courtyard's gates) but not offered in the menu, on the landing page or in the lobby. */
  hidden?: boolean;
}

/**
 * The finished stories of the wide lands, from land-stories.json. One line there does everything: the menu, the landing page and the lobby offer
 * it, a few new lands that tell it are dealt every few hours (.github/workflows/lands.yml), and a random wide land is often one of those (lands.ts).
 * `trouble` is its name in tools/wilds/land-story.mjs, whose lands carry the marker `tale-<trouble>`; `kept` is a land in game/kept-lands that
 * tells it, for when no dealt one can be had; `id` is its word in the address (#story.<id>), without a dash. why: design/2026-12-29-stories-are-easy-to-find
 */
export interface LandStory { readonly id: string; readonly trouble: string; readonly name: string; readonly blurb: string; readonly kept: string }
export const LAND_STORIES: readonly LandStory[] = FINISHED;
const STORY = 'story.';
export const storyId = (id: string): string => STORY + id;
export const storyNamed = (id: string | null | undefined): LandStory | undefined => LAND_STORIES.find((s) => STORY + s.id === id);

/** The scenarios the game offers, in menu order. */
export const SCENARIOS: readonly Scenario[] = [
  { id: 'opening', name: 'The opening', blurb: 'Graduation day at the academy, and the day everything breaks.', card: 'Graduation day at the academy, and the day everything breaks.', room: 'opening', kind: 'campaign' },
  { id: 'wide', name: 'A wide land nobody has walked', blurb: 'Villages, rivers, camps and open country, a new land each time.', card: 'Villages, rivers, camps and open country, new each time. Go where you like.', room: 'land', kind: 'place' },
  { id: 'land', name: 'A road nobody has walked', blurb: 'One road through a new land each time.', card: 'A new land each time. Nobody knows what is on the road.', room: 'land', kind: 'place' },
  { id: 'survive', name: 'Survive', blurb: 'Endless waves in an empty town split by a river. See how far you get.', room: 'crossing', kind: 'place' },
  { id: 'practice', name: 'The practice ground', blurb: 'Three dummies and every rune, to try things out.', card: 'Three dummies and every rune, to try things out.', room: 'practice', kind: 'place', key: '1' },
  ...LAND_STORIES.map((s): Scenario => ({ id: STORY + s.id, name: s.name, blurb: s.blurb, room: 'land', kind: 'story' })),
  { id: 'lobby', name: 'The hall of doors', blurb: 'Fights to rate: try spells on dummies, pick one, and walk in with your friends.', room: 'lobby', kind: 'test' },
  { id: 'challenge', name: 'Fights to rate', blurb: 'Guess how hard a fight is, win it, rate it, and see its builder\'s guess.', room: 'challenge', kind: 'test', hidden: true },
  { id: 'foes', name: 'Enemies and packs', blurb: 'The cult, the dead, goblins with a job, and whole packs to fight.', room: 'foes', kind: 'test' },
  { id: 'barrow', name: 'A barrow, in plain blocks', blurb: 'Fighting indoors: close rooms, the dead in the walls, a hall that shuts.', room: 'barrow', kind: 'test' },
  { id: 'lengths', name: 'One fight, three lengths', blurb: 'The goblins\' toll gate as a short, a standard and a long fight.', room: 'lengths', kind: 'test' },
  { id: 'furrow', name: 'The ox and his bell', blurb: 'Carry a bell and a beast as big as a cottage follows, all the way to a barn.', room: 'furrow', kind: 'test' },
  { id: 'stag', name: 'The white stag', blurb: 'A herd of smoke runs round the old stones at night. Get the stag to hit one.', room: 'stag', kind: 'test' },
  { id: 'lake', name: 'The Landlord of the lake', blurb: 'A village under a lake. Turn the brass arm: the water opens where it points.', room: 'lake', kind: 'test' },
  { id: 'sledge', name: 'The wagon of ice', blurb: 'A goblin warlord slides at the gate behind ice. Open it, and mind the buckets.', room: 'sledge', kind: 'test' },
  { id: 'class', name: 'The evening class', blurb: 'A wizard teaches goblins to cast in a chalk mine. He is safe while they do.', room: 'class', kind: 'test' },
  { id: 'pit', name: 'The spare sun', blurb: 'A high priest nothing can hurt while light falls on him. Three mirrors throw it.', room: 'pit', kind: 'test' },
  { id: 'oath', name: 'The king behind his doors', blurb: 'The dead carry doors for shields, and a king walks for the way out behind them.', room: 'oath', kind: 'test' },
  { id: 'bell', name: 'The supper bell', blurb: 'A troll comes to a knock on the old chain. Behind a log wall is a Cook.', room: 'bell', kind: 'test' },
  { id: 'portals', name: 'Glass and portals', blurb: 'Magic that goblins hold: glass, portals, and casters of each element.', room: 'portals', kind: 'test' },
  { id: 'trip', name: 'A trip through the wilds', blurb: 'The first road, always the same: a camp, a dark town, a village.', room: 'trip', kind: 'test' },
  // off the list: the opening has what these tried, or the lands nobody has walked do. why: design/2026-12-28-a-shorter-scenario-list
  { id: 'drum', name: 'The practice drum', blurb: 'The opening\'s yard: straw goblins on a brass drum to learn on, the drum to stop once it breaks loose, and the sergeant\'s maul to hop.', room: 'drum', kind: 'test', hidden: true },
  { id: 'flame', name: 'Guard the flame', blurb: 'The ward line in grey: steady the pylon\'s well for Shield, cross under volleys behind your own glass, then guard the burning cart.', room: 'flame', kind: 'test', hidden: true },
  { id: 'ice', name: 'Your own ice', blurb: 'The harbor in grey: hold the quay while goblins walk in over the frozen bay, take Cold, then lay your own ice over open water to the islet.', room: 'ice', kind: 'test', hidden: true },
  { id: 'wilds', name: 'A camp in the wilds', blurb: 'A trial: a goblin camp cut out of a generated land. Woodcutters by the road, a palisade with two ways in, and everybody busy until they notice you.', room: 'wilds', kind: 'test', hidden: true },
  { id: 'trip2', name: 'The second road through the wilds', blurb: 'A trial: another generated land with its own trouble. What waits along the road is yours to find out.', room: 'trip2', kind: 'test', hidden: true },
  { id: 'trip3', name: 'The third road through the wilds', blurb: 'A trial: another generated land with its own trouble. What waits along the road is yours to find out.', card: 'A road through the wilds, and somebody else who wants it.', room: 'trip3', kind: 'test', hidden: true },
  { id: 'trip4', name: 'The fourth road through the wilds', blurb: 'A trial: another generated land with its own trouble. What waits along the road is yours to find out.', card: 'A road through the wilds, with goblins on it.', room: 'trip4', kind: 'test', hidden: true },
  { id: 'trip5', name: 'The fifth road through the wilds', blurb: 'A trial: another generated land with its own trouble. What waits along the road is yours to find out.', room: 'trip5', kind: 'test', hidden: true },
  { id: 'trip6', name: 'The sixth road through the wilds', blurb: 'A trial: another generated land with its own trouble. What waits along the road is yours to find out.', room: 'trip6', kind: 'test', hidden: true },
  { id: 'buildings', name: 'The buildings yard', blurb: 'A building made in the map editor, standing in the game: walk round it and up its porch steps.', room: 'buildings', kind: 'test', hidden: true },
  { id: 'court', name: 'The old courtyard', blurb: 'The academy\'s central court and its great armillary: the hub every road leaves from.', room: 'court', kind: 'test', hidden: true },
  { id: 'infirmary', name: 'The opening: the infirmary', blurb: 'Outside the main gate on the battery road: the wounded under tents round a failing well (grey-box).', room: 'infirmary', kind: 'test', hidden: true },
  { id: 'district', name: 'The opening: the grey walk', blurb: 'The whole opening district as grey boxes, to walk the hour end to end: every stop at its place and height, joined by roads and flights.', room: 'district', kind: 'test', hidden: true },
];

/** The scenarios that are a land nobody has walked, a road, a wide one or one that tells a story (lands.ts rolls which), and the ids of the lands themselves: those of the wide ones begin with `landb1`, which the dealer gives no road. */
export const ANY_LAND = 'land', ANY_WIDE = 'wide';
export const rolls = (id: string | null | undefined): boolean => id === ANY_LAND || id === ANY_WIDE || !!storyNamed(id);
export const isLand = (id: string | null | undefined): boolean => /^land[0-9a-f]{8}$/.test(id ?? '');
export const isWide = (id: string | null | undefined): boolean => isLand(id) && id!.startsWith('landb1');
/** The scenario with this id, or that plays in this room: one of the list, or a dealt land. */
export const scenarioNamed = (id: string | null | undefined): Scenario | undefined => (isLand(id) ? { ...SCENARIOS.find((s) => s.id === (isWide(id) ? ANY_WIDE : ANY_LAND))!, id: id!, room: id! } : SCENARIOS.find((s) => s.id === id));

/** The scenarios the menu, the landing page and the lobby offer. */
export const OFFERED: readonly Scenario[] = SCENARIOS.filter((s) => !s.hidden);

/**
 * Where a scenario can be started part-way, for the landing page (which can't load the sim): the checkpoints after its
 * first, as ?at= ids. test/menu.test.ts holds these to the sim's own (scenarios.ts checkpointsOf).
 */
export const CHECKPOINT_NAMES: Readonly<Record<string, readonly { id: string; name: string }[]>> = {
  portals: [{ id: 'portal', name: 'A portal, held by one' }, { id: 'wide', name: 'A wide portal, held by two' }, { id: 'fire', name: 'A caster of Fire' }, { id: 'cold', name: 'A caster of Cold' }, { id: 'life', name: 'A caster of Life' }, { id: 'shield', name: 'A caster of Shield' }],
  foes: [{ id: 'cult', name: 'The sun cult' }, { id: 'dead', name: 'The dead' }, { id: 'horn', name: 'Goblins: the war drum' }, { id: 'wheel', name: 'Goblins: the wheel bearer' }, { id: 'pots', name: 'Goblins: the fire pots' }, { id: 'drum', name: 'Goblins: the drummer' }, { id: 'bolt', name: 'Goblins: the bolt carrier' }, { id: 'rider', name: 'Goblins: the brute with a rider' }, { id: 'bees', name: 'Goblins: the beekeeper' }, { id: 'band', name: 'Goblins: all of them together' }, { id: 'line', name: 'A pack: archers behind wheels' }, { id: 'camp', name: 'A pack: a camp as on the roads' }, { id: 'mender', name: 'A pack: the brute they keep on his feet' }, { id: 'chase', name: 'A pack: the drummer and the grabbers' }, { id: 'pincer', name: 'A pack: archers ahead, grabbers behind' }, { id: 'ahead', name: 'Ten enemies, all from one side' }, { id: 'round', name: 'The same ten, all round you' }, { id: 'bunch', name: 'Six archers, close together' }, { id: 'apart', name: 'The same six, spread out' }, { id: 'swarm', name: 'Two dozen goblins, half from each side' }, { id: 'roots', name: 'Four rootwalkers with pods' }, { id: 'boars', name: 'Three hedge boars' }, { id: 'wallow', name: 'The big boar and three more' }],
  barrow: [{ id: 'gallery', name: 'The gallery' }, { id: 'hall', name: 'The hall that shuts' }, { id: 'light', name: 'A room to try the light in' }],
  lengths: [{ id: 'standard', name: 'The standard fight' }, { id: 'long', name: 'The long fight' }],
  furrow: [{ id: 'gate', name: 'The narrow place' }, { id: 'yard', name: 'The log fence and the yard' }, { id: 'yoke', name: 'The yoke: pull him loose' }, { id: 'yoke-2', name: 'The yoke: keep him walking' }, { id: 'yoke-3', name: 'The yoke: hang up the bell' }],
  lake: [{ id: 'church', name: 'The church' }, { id: 'dropped', name: 'The arm on the ground' }, { id: 'calm', name: 'Only the lake' }],
  stag: [{ id: 'wolves', name: 'The wolves' }, { id: 'broken', name: 'The broken stones' }],
  class: [{ id: 'place', name: 'The place he prepared' }, { id: 'all', name: 'Everything he knows' }, { id: 'closed', name: 'With two classes closed' }],
  sledge: [{ id: 'wagon', name: 'The wagon' }, { id: 'foot', name: 'The warlord on foot' }],
  pit: [{ id: 'last', name: 'The last mirror' }, { id: 'edge', name: 'At the edge of the pit' }],
  oath: [{ id: 'king', name: 'The king, two knights' }, { id: 'king-5', name: 'The king, all five knights' }, { id: 'king-2', name: 'His army marches' }, { id: 'king-3', name: 'He tears off his door' }],
  bell: [{ id: 'yard', name: 'The kitchen yard' }, { id: 'larder', name: 'The larder is empty' }, { id: 'gate-fed', name: 'The gate, and a troll that has eaten' }, { id: 'larder-fed', name: 'Lids on' }],
  trip: [{ id: 'cutters', name: 'The woodcutters' }, { id: 'camp', name: 'The camp in the woods' }, { id: 'ambush', name: 'The cart on the road' }, { id: 'town', name: 'The shadow town' }, { id: 'village', name: 'The last of the road' }],
  opening: [
    { id: 'courtyard', name: 'The courtyard' }, { id: 'yard', name: 'The drill yard' }, { id: 'infirmary', name: 'The infirmary' },
    { id: 'infirmary-free', name: 'The infirmary: the well cut free' }, { id: 'infirmary-lit', name: 'The infirmary: every line relit' },
    { id: 'ambush', name: 'The lawn below the battery: the ambush' },
    { id: 'battery', name: 'The battery: arriving at its south gate' },
    { id: 'battery-well-failing', name: 'The battery: the crystal failing' }, { id: 'battery-burst', name: 'The battery: the crystal bursting' }, { id: 'battery-repair', name: 'The battery: the repair' }, { id: 'shield', name: 'The shield fight: the dark pylon past the bridge' }, { id: 'water', name: 'The dry basin: the dead well below the wall' }, { id: 'yard-fire', name: 'The guards\' yard on fire' }, { id: 'gate', name: 'The main gate: the last fire in the yard is out' }, { id: 'harbor', name: 'The harbor: the frozen bay' }, { id: 'lighthouse', name: 'The harbor: the way to the lighthouse' }, { id: 'floes', name: 'The harbor: the goblins on the floes' }, { id: 'quarry', name: 'The quarry: the haul road up from the harbor' }, { id: 'bend', name: 'The bend above the quarry: the hammer has stopped' }, { id: 'court', name: 'The court: a ring off its track' }, { id: 'end', name: 'The way back: the last fight won' },
    { id: 'freeplay', name: 'Free play: everything unlocked' },
  ],
};

/** The list's groups, in order: the game itself first, then its stories one by one, then the rooms that try one thing. */
export const GROUPS: readonly { title: string; scenarios: readonly Scenario[] }[] = [
  { title: 'The game', scenarios: OFFERED.filter((s) => s.kind === 'campaign' || s.kind === 'place') }, { title: 'Stories', scenarios: OFFERED.filter((s) => s.kind === 'story') }, { title: 'Tests', scenarios: OFFERED.filter((s) => s.kind === 'test') },
];

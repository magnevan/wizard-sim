/**
 * What each tuning knob does, and its reach: the spells, weapons, guards and enemies that change with it. One line per
 * knob, for the Tune panel (tune-panel.ts); it loads with the panel, so none of this text is in the entry chunk.
 * test/tune-notes.test.ts fails for a knob with no note, and `npm run probe -- tools/tune-reach.probe.ts` doubles every
 * knob in the sim and lists what changed outside its declared reach.
 *
 * Reach is a list of tokens (reach.ts matches them):
 *   you                every wizard, whatever they cast
 *   spell              every spell;  channel: every held Force cast
 *   fire/force         one cell of the spell grid (the queue's form / the cast); either side may be *
 *   fire/force+ice     ...when the queue also holds that element
 *   +fire              anything with that element in it: spells and conjured weapons
 *   weapon, weapon:fire, guard, guard:ember, enemy, enemy:brute
 *   in:survive         only in use where that is on (see reach.ts Uses): the panel says so when it isn't
 * A device follows the spell it casts by itself: a turret its Force cell, a glyph its Place cell, a parting blink its Area cell.
 */
import { ARCHETYPES } from '@wizard-sim/sim';

/** When a change shows: at once, on the next body to spawn, or at the next room load. */
export type When = 'now' | 'spawn' | 'room';
export interface Note { text: string; reach: string; when: When }

const notes: Record<string, Note> = {};
/** `prefix.key: [text, reach, when]`. */
function add(prefix: string, rows: Record<string, readonly [text: string, reach: string, when?: When]>): void {
  for (const [k, [text, reach, when]] of Object.entries(rows)) notes[`${prefix}.${k}`] = { text, reach, when: when ?? 'now' };
}

// ---- runes and casting ----

add('runes', {
  regen: ['Runes you get back a second in total, shared among the pools that aren\'t full. The main pace knob: lower means fewer, more deliberate casts. The battery\'s defences refill at this rate too.', 'in:ownregen you'],
  emptyShare: ['How many shares of the regen a pool with less than one rune takes; every other pool takes one. Higher: the element you just ran out of comes back sooner, the rest slower.', 'you'],
  surviveStart: ['Survive: runes per element at the start of a run, before power-ups.', 'in:survive you'],
  ...Object.fromEntries(['water', 'life', 'cold', 'lightning', 'arcane', 'fire', 'earth'].map((el) => [`max.${el}`,
    [`How many ${cap(el)} runes your pool holds, which is also the most you can put in one spell.${el === 'fire' ? ' The battery\'s defences hold this many too.' : ''} The opening hands out its own amounts; only its free play uses this.`, `in:${el === 'fire' ? 'firepool' : 'pools'} you +${el}`] as const])),
});
add('charge', {
  fullSec: ['Seconds a one-rune charged cast takes to fill. More runes take longer, by the square root (4 runes: twice this).', 'earth/force arcane/area arcane/conjure life/force+earth'],
  minShare: ['The share of its runes, and of its strength, that a tap spends. 1: a tap is as strong as a full charge.', 'arcane/area arcane/conjure earth/force life/force+earth'],
  minReach: ['How far an uncharged Arcane nova or burst would reach, as a share of its full reach. A tap already spends some charge (Charge min share), so it reaches a bit further than this.', 'arcane/area arcane/conjure'],
});
add('rhythm', {
  dryTap: ['Seconds within which two Sigil presses with no free Binding count as a double-tap, which dismisses what is under the cursor.', 'sigil/*'],
  windup: ['Seconds before any spell goes off, on top of the wind-up per rune. Blink skips it; conjuring a weapon or guard has it too.', 'spell weapon guard'],
  windupPerRune: ['Extra wind-up for each rune in the spell: what makes big spells feel heavy.', 'spell weapon guard'],
  recovery: ['Seconds after a cast before the next can start. Weapon Heavies and most Specials use it too; Strikes and Sweeps have their own.', 'spell weapon guard'],
  dragMin: ['How far the cursor must move while Place is held before it counts as drawing a line rather than a tap.', 'shield/place sigil/place'],
  naturalChannel: ['Seconds a held spell is free before it starts costing runes. It is also how long a turret holds one.', 'channel'],
  upkeep: ['Runes a second a held spell costs once its free time is over, for each rune in it.', 'channel'],
  castBuffer: ['Seconds a cast pressed while you are busy waits for its turn. Higher forgives early presses; too high and old presses go off late.', 'spell weapon'],
  chargeMax: ['Seconds past a tap that a weapon Heavy takes to charge fully. Spells charge by their own knob (charge, full sec).', 'weapon'],
});

// ---- damage and healing ----

const DMG = (el: string, also: string, extra = ''): readonly [string, string] => [`Damage of one ${cap(el)} rune in one hit. Held spells deal this a second instead.${extra}`, `+${el}${also}`];
add('damage', {
  water: DMG('water', ' guard:tide', ' Steam counts as a Water and a Fire.'),
  cold: DMG('cold', ' guard:rime'), lightning: DMG('lightning', ' guard:spark'), arcane: DMG('arcane', ' enemy:caster', ' Its disruption of shields, wards and devices grows with it. The archer\'s arrows are Arcane too, so they hit harder with it.'),
  fire: DMG('fire', ' guard:ember', ' Most of it burns on afterwards as well, so this moves burning too.'),
  earth: DMG('earth', ''), ice: DMG('ice', ' guard:spike', ' An Ice rune is two runes (Water and Cold), so it hits like two.'),
});
add('combat', {
  healPerLife: ['Health one Life rune heals in one hit. Held heals give this a second.', '+life'],
  channelRate: ['Damage and healing a second of every beam and spray, times this. The Shard stream follows it too; the Lightning arc doesn\'t.', 'fire/force steam/force water/force cold/force arcane/force ice/force life/force'],
  channelStatus: ['How many times faster held spells push, compared with one-shot hits.', 'water/force life/force+water'],
  sprayFalloff: ['Sprays: the share of the damage that everyone behind the nearest body takes. 1 = the whole crowd takes all of it.', 'fire/force water/force cold/force steam/force life/force+water life/force+cold life/force+fire'],
  formScaling: ['What each extra rune of the leading element adds, as a share of the first rune\'s damage. Rocks and sprays have their own curves; this is everything else, including rings, blasts and beams.', 'spell'],
  sprayExp: ['How damage from Fire, Cold and Water grows with more of the same rune in a spell: runes to this power (0.5 = square root). Higher makes all-in spells much stronger. Ice follows Form scaling instead.', '*/*+fire */*+water */*+cold'],
  rockExp: ['How the Rock grows with Earth runes: runes to this power. Above 1, an all-Earth rock beats two smaller ones.', 'earth/force'],
});

// ---- statuses ----

add('status', {
  soakPool: ['How much water it takes to soak a body through: this times the square root of its max health. Higher: everything is harder to soak.', '+water +fire guard:tide'],
  soakPerRune: ['How much each Water rune in a hit soaks its target.', '+water guard:tide'],
  soakDecay: ['Share of a full soaking that dries off each second.', '+water guard:tide'],
  dryPerRune: ['How much soaking each Fire rune in a hit dries off. A wet target must dry before it can burn.', '+fire'],
  burn: ['Seconds a burn is spread over; every new Fire hit starts the time again. Longer means the same damage, slower.', '+fire guard:ember enemy:imp'],
  burnBase: ['Burn damage added when a hit sets fire to something that wasn\'t burning.', '+fire enemy:imp'],
  burnShareFire: ['How much of a hit\'s Fire damage burns on afterwards. 1.5 = the burn adds one and a half times the hit.', '+fire'],
  burnShareRest: ['How much of the other elements\' damage burns on, in a hit that also carries Fire.', '+fire'],
  burnCap: ['The most burn damage one body can be carrying.', '+fire guard:ember enemy:imp'],
  burnFloorTouch: ['Burn from first stepping into a fire on the floor, for each Fire rune that made it.', 'fire/place guard:ember'],
  burnFloorRate: ['Burn added each second you stay in a fire on the floor, for each Fire rune that made it.', 'fire/place guard:ember'],
  burnAura: ['Burn the Fire aura adds every half second to enemies near you, for each Fire rune in it.', 'sigil/self+fire'],
  burnContact: ['Burn on a melee attacker who hits someone carrying the Ember targe.', 'guard:ember'],
  chillPool: ['How much frost it takes to fill a body\'s chill: this times the square root of its max health. Higher: everything is harder to slow and freeze.', '+cold +ice guard:spike guard:rime'],
  chillPerRune: ['Frost each Cold rune in a hit adds.', '+cold +ice guard:spike'],
  chillDecay: ['Share of a full chill that thaws each second, even under fire. Higher: tough enemies need a stronger source of Cold.', '+cold +ice guard:spike guard:rime'],
  chillSlow: ['How much slower a fully chilled body walks and attacks. 0.6 = 60 % slower. Wizards are slowed the same way.', '+cold +ice guard:spike guard:rime enemy'],
  iceChill: ['How much an Ice rune chills, as a share of a Cold rune.', '+ice guard:spike'],
  freezeMin: ['How chilled a wet body must be before it freezes (0 to 1). Lower: freezing comes sooner.', '+cold +ice +water guard:tide guard:rime'],
  freezeShort: ['Seconds frozen at the lowest chill that freezes.', '+cold +ice +water guard:tide guard:rime'],
  freeze: ['Seconds frozen at full chill.', '+cold +ice +water guard:tide guard:rime'],
  shockRate: ['How likely a Lightning hit is to stun. Each rune, and a smaller target, makes it likelier; it never reaches certainty.', '+lightning guard:spark'],
  shockRef: ['The max health at which the shock chance counts as written. Higher: big enemies are stunned more often.', '+lightning guard:spark'],
  stunTime: ['Seconds a shock stuns.', '+lightning guard:spark'],
  knockRate: ['How likely an Earth hit is to knock its target down. Each rune, and a smaller target, makes it likelier.', '+earth'],
  knockRef: ['The max health at which the knockdown chance counts as written. Higher: big enemies fall more often.', '+earth'],
  knockMin: ['The lightest Earth hit that can knock anyone down, in runes. A weak leak through stone armour stays under it.', '+earth'],
  knockdown: ['Seconds a knockdown lasts.', '+earth guard:bulwark'],
  wetShockMult: ['Lightning damage on a soaked target, times this. A half-soaked one gets half the bonus.', '+lightning guard:spark'],
  shatterMult: ['Damage of an Earth hit, or the frost spear\'s dash, on a frozen target, times this. The freeze ends.', '+earth weapon:cold'],
  steamDamage: ['Damage of steam (Water and Fire together), as a share of what the same runes would deal.', '+steam'],
  steamBurn: ['How much of the usual burn steam lights.', '+steam'],
  veilForget: ['How close an enemy that lost you in steam must get to where it last saw you before it gives up.', 'steam/place sigil/self+steam'],
});
add('surface', {
  water: ['Seconds a puddle lasts.', 'water/place guard:tide'],
  ice: ['Seconds an ice floor lasts: a frozen puddle, or where the frost spear\'s javelin lands.', 'cold/place ice/place weapon:cold guard:rime'],
  fire: ['Seconds a fire on the floor lasts.', 'fire/place'],
  iceChill: ['Frost a second that an ice floor adds to whoever stands on it.', 'cold/place ice/place weapon:cold guard:rime'],
  steamRadius: ['How wide a steam cloud gets, at most, when fire boils a puddle.', 'fire/place water/place'],
  steamLife: ['Seconds the steam from a boiled puddle lasts.', 'fire/place water/place'],
  drizzleLife: ['Seconds of drizzle when Cold passes through a steam cloud.', '+cold +ice'],
  meltPuddle: ['How wide a puddle Fire leaves where it burns an ice wall.', '+fire shield/place+ice shield/area+ice'],
});

// ---- spell shapes ----

const STREAM = 'ice/force';
const BURSTS = '*/conjure';
const RINGS = 'fire/area water/area cold/area ice/area steam/area arcane/area life/area';
const SPRAYS = 'fire/force water/force cold/force steam/force';
const LIFE_SPRAYS = 'life/force+water life/force+cold life/force+fire';
const CARRIED_ROCK = 'earth/force+water earth/force+fire earth/force+cold earth/force+lightning earth/force+arcane earth/force+steam';
const FLOORS = 'fire/place water/place cold/place ice/place steam/place';
const EARTH_BURST = 'earth/conjure life/conjure+earth';
add('shapes', {
  beamRange: ['How far a beam reaches. It is past the edge of the screen, so in play a beam runs until it hits something.', 'arcane/force life/force'],
  beamWidth: ['How thick a beam is for hitting. Wider forgives poor aim.', 'arcane/force life/force'],
  sprayRange: ['How far a one-rune spray reaches.', `${SPRAYS} ${LIFE_SPRAYS}`],
  sprayPerRune: ['Extra spray reach for each rune past the first.', `${SPRAYS} ${LIFE_SPRAYS}`],
  sprayBulb: ['How fat a spray\'s far end is, as a share of its reach.', `${SPRAYS} ${LIFE_SPRAYS}`],
  sprayBulbPerRune: ['How much fatter the spray\'s end gets for each rune past the first.', `${SPRAYS} ${LIFE_SPRAYS}`],
  arcPower: ['Strength of each zap of the held Lightning arc, as a share of a full hit. It aims itself, so it is kept low.', 'lightning/force'],
  dischargePower: ['Strength of Discharge (Lightning round you) on each enemy.', 'lightning/area'],
  strikePower: ['Strength of the Lightning strike called down at the cursor.', 'lightning/place'],
  closePower: ['How much harder Earth\'s and Arcane\'s close casts hit than their placed ones: the Earthquake, the Arcane nova and both bursts.', 'earth/area arcane/area earth/conjure arcane/conjure'],
  geyserPower: ['Strength of the Geyser\'s eruption.', 'earth/place'],
  lifeBeamPower: ['Healing of the Life beam, times this.', 'life/force'],
  healRingPower: ['Healing of the Healing ring, times this.', 'life/area'],
  palmPower: ['Healing of the Healing palm, times this.', 'life/conjure'],
  chainHealPower: ['Healing of each zap of Chain heal (Life with Lightning).', 'life/force+lightning'],
  arcRange: ['How far the held Lightning arc finds its first target.', 'lightning/force life/force+lightning'],
  arcJump: ['How far Lightning jumps from one body to the next: the arc, the Shock burst, and rocks and beams carrying Lightning.', 'lightning/force lightning/conjure life/force+lightning earth/force+lightning arcane/force+lightning'],
  arcInterval: ['Seconds between zaps of the held Lightning arc. Lower: more zaps, so more damage.', 'lightning/force life/force+lightning'],
  arcJumps: ['How many times the Lightning arc jumps on. Each extra Lightning rune adds one more.', 'lightning/force life/force+lightning'],
  arcWetPick: ['How soaked a body must be before Lightning prefers jumping to it over a nearer dry one.', 'lightning/* arcane/force+lightning earth/force+lightning weapon:lightning'],
  missileSpeed: ['How fast shards fly. Rocks, the triple ice shards and weapon shots have speeds of their own.', 'ice/force life/force+ice life/force+earth'],
  missileLife: ['Seconds a shot flies before it fades, for those with no range of their own: the wand\'s bolts and the healing stone.', 'life/force+earth weapon:arcane'],
  missileRadius: ['How big a plain missile is for hitting, where the spell doesn\'t set its own size.', 'life/force+earth'],
  iceShardSpeed: ['How fast the three shards of Earth with Ice fly.', 'earth/force+ice'],
  iceShardShare: ['What each of those three shards hits for, as a share of the whole rock.', 'earth/force+ice'],
  iceShardGap: ['Pause between those three shards leaving, in sixtieths of a second.', 'earth/force+ice'],
  iceShardFan: ['How far apart those three shards fan out, in turns.', 'earth/force+ice'],
  rockSpeed: ['How fast a rock flies, whatever it carries and however long you charge it.', 'earth/force'],
  rockRange: ['How far a rock flies before it drops.', 'earth/force'],
  splashCore: ['A rock carrying another element: how wide the full-strength middle of its splash is.', CARRIED_ROCK],
  splashCoreEarth: ['How much wider that middle gets for each Earth rune.', CARRIED_ROCK],
  splashMid: ['How far the weaker second ring of the splash reaches past the middle.', CARRIED_ROCK],
  splashMidRune: ['How much further that second ring reaches for each carried rune.', CARRIED_ROCK],
  splashOuterRune: ['How far the outermost ring (burn, chill or soak only, no damage) reaches for each carried rune.', CARRIED_ROCK],
  splashPower: ['Strength of the second ring, as a share of the direct hit.', CARRIED_ROCK],
  splashAhead: ['How far forward the outer rings land, as a share of their size, so the splash washes on past the target.', CARRIED_ROCK],
  splashCharge0: ['Splash size with no charge at all; the charge knob below adds to it.', CARRIED_ROCK],
  splashChargeK: ['How much charging the throw grows the splash.', CARRIED_ROCK],
  shardCount: ['How many healing shards one cast throws, before extras.', 'life/force+ice'],
  shardSpread: ['Gap between healing shards, in turns. Lower packs them tighter.', 'life/force+ice'],
  healShardRange: ['How far a healing shard flies.', 'life/force+ice'],
  healSeekCone: ['How far off its heading a healing shard looks for a hurt ally, in turns.', 'life/force+ice'],
  healSeekRange: ['How near a hurt ally must be for a healing shard to turn toward them.', 'life/force+ice'],
  healTurn: ['How sharply a healing shard can turn, in turns a second.', 'life/force+ice'],
  healShardPower: ['What each healing shard heals, as a share of a full heal.', 'life/force+ice'],
  caltropLife: ['Seconds caltrops stay on the ground.', 'ice/place'],
  caltropPerU: ['Damage caltrops deal for each unit walked through them, as a share of a full hit. Standing still is safe.', 'ice/place guard:spike'],
  iceFlight: ['How much faster the Shard stream\'s shards fly than other missiles.', STREAM],
  streamRate: ['Shard stream: shards a second with one Ice. More Ice fires faster. Damage a second stays the same; stream power sets that.', STREAM],
  streamPower: ['Shard stream: damage a second, against a beam with the same runes. The knob for how strong it is.', STREAM],
  streamSpread: ['Shard stream: how loose the aim is when you start holding, in turns either side.', STREAM],
  streamSettled: ['Shard stream: how loose the aim still is once it has settled.', STREAM],
  streamSettle: ['Shard stream: seconds of holding before the aim settles.', STREAM],
  streamRange: ['Shard stream: the furthest you can aim it.', STREAM],
  streamLandAlong: ['Shard stream: how far past the aim point shards may come down.', STREAM],
  streamLandAcross: ['Shard stream: how far to either side of the aim point shards may come down.', STREAM],
  streamArc: ['Shard stream: 1 = shards swing out to the side and curve in on the cursor; 0 = they fly straight.', STREAM],
  streamArcSpread: ['Shard stream: which way the outer lanes leave, in turns off your aim. 0.25 = sideways, 0.4 = behind you.', STREAM],
  streamArcOut: ['Shard stream: how far the rear lanes float straight out before they turn. 0 = they turn at once.', STREAM],
  streamArcRadius: ['Shard stream: how wide a circle a curving shard turns on.', STREAM],
  streamArcStart: ['Shard stream: how fast a shard floats and turns, as a share of its full speed.', STREAM],
  streamArcBoost: ['Shard stream: seconds a shard takes to race up to full speed once it faces the cursor.', STREAM],
  streamLanes4At: ['Shard stream: how many Ice before it fires in 4 lanes.', STREAM],
  streamLanes6At: ['Shard stream: how many Ice before it fires in 6 lanes.', STREAM],
  streamLanes8At: ['Shard stream: how many Ice before it fires in 8 lanes.', STREAM],
  streamLanes10At: ['Shard stream: how many Ice before it fires in 10 lanes.', STREAM],
  streamJitter: ['Shard stream: how far off the beat each shard may leave, as a share of the gap between shots.', STREAM],
  streamArcJitter: ['Shard stream: how much each shard\'s direction wobbles, in turns.', STREAM],
  streamShuffle: ['Shard stream: 1 = the lanes fire in a new order every round; 0 = always the same order.', STREAM],
  novaRadius: ['How wide the rings round you are with one rune. The Earthquake is 1 wider.', `${RINGS} earth/area`],
  novaPerRune: ['How much wider a ring gets for each extra rune.', `${RINGS} earth/area`],
  placeRange: ['How far from you a Place spell can land, walls, glyphs and turrets included.', '*/place sigil/force'],
  patchRadius: ['How wide a floor patch, rain, fog, steam cloud or field of caltrops is with one rune.', FLOORS],
  patchLife: ['Seconds a freezing fog or steam cloud lasts. Fires, puddles and rain have their own.', 'cold/place steam/place'],
  lingerPerRune: ['How much longer floors, fog, steam and caltrops last for each extra rune.', FLOORS],
  rainLife: ['Seconds of rain with one Water.', 'water/place guard:tide'],
  rainPerRune: ['Extra seconds of rain for each further Water.', 'water/place guard:tide'],
  delayedBlast: ['Seconds between placing a Geyser or Arcane blast and it going off: the time enemies have to walk out.', 'earth/place arcane/place'],
  swingRange: ['Reach of the bare staff\'s shove.', 'weapon:staff'],
  imbueRange: ['How far a burst (Shift+RMB with runes) reaches, aimed close.', `fire/conjure water/conjure cold/conjure ice/conjure steam/conjure arcane/conjure`],
  imbuePerRune: ['Extra burst reach for each rune past the first.', 'fire/conjure water/conjure cold/conjure ice/conjure steam/conjure arcane/conjure lightning/conjure'],
  imbueHalf: ['Half-width of the burst\'s cone, in turns, aimed close.', 'fire/conjure water/conjure cold/conjure ice/conjure steam/conjure arcane/conjure lightning/conjure'],
  imbueLineRange: ['How far the Stone burst\'s tremor runs with one rune.', EARTH_BURST],
  imbueLinePerRune: ['Extra tremor length for each rune past the first.', EARTH_BURST],
  imbueLineHalf: ['How far to either side of its line the tremor hits.', EARTH_BURST],
  forkRange: ['How far the Shock burst\'s bolts reach.', 'lightning/conjure'],
  forkTargets: ['How many enemies the Shock burst\'s bolts strike at once. Each extra Lightning adds one.', 'lightning/conjure'],
  forkPower: ['Strength of each of the Shock burst\'s first bolts.', 'lightning/conjure'],
  forkJump: ['Strength of the second hit, when those bolts jump on.', 'lightning/conjure'],
  imbuePower: ['Strength of a burst against the ring of the same element. 1 = the same. Lightning\'s has its own knobs.', 'fire/conjure water/conjure cold/conjure ice/conjure steam/conjure arcane/conjure earth/conjure'],
  selfAim: ['How close to yourself the cursor must be for a burst to become the ring, and a Place to land on you.', `${BURSTS} */place`],
  imbueStretchFrom: ['How far out you must aim before a burst starts getting longer and narrower.', BURSTS],
  imbueStretchTo: ['How far out you must aim for a burst to be at its longest and narrowest.', BURSTS],
  imbueFarReach: ['How many times further a burst reaches at its longest.', BURSTS],
  imbueFarHalf: ['How narrow a burst\'s cone is at its longest, as a share of its usual width.', BURSTS],
  fireBlast: ['Direct hit of the Fire ring, burst, blink and orbitals, times this. The burn comes on top and grows with it.', 'fire/area fire/conjure steam/area steam/conjure sigil/area+fire sigil/area+steam'],
  iceBlast: ['Hit of the Ice ring, burst and orbitals, times this.', 'ice/area ice/conjure sigil/area+ice'],
  arcaneBlast: ['Hit of the Arcane nova, blast, burst and orbitals, times this. The held beam is not touched.', 'arcane/area arcane/place arcane/conjure sigil/area+arcane'],
  coldBlast: ['Hit of the Frost ring, burst and orbitals, times this. The chill of the ring is not touched.', 'cold/area cold/conjure sigil/area+cold'],
  push: ['How hard Water shoves, for each Water rune.', 'water/force water/area water/conjure life/force+water earth/*+water ice/*+water weapon:water guard:tide sigil/area+water'],
  ringChill: ['How many times harder the Frost ring chills than other Cold hits.', 'cold/area'],
  ringPush: ['How many times harder the Splash ring and Water burst shove than the spray.', 'water/area water/conjure'],
  burstRadius: ['How wide the small bursts are round the target of a beam that carries more Arcane.', 'arcane/force'],
  beamModEvery: ['Seconds between the extra bursts or Lightning jumps of a beam that carries them.', 'arcane/force'],
  beamModPower: ['Strength of each of those extra bursts or jumps, as a share of a one-shot hit.', 'arcane/force'],
});

// ---- Arcane on held magic ----

add('dispel', { perRune: ['How much held magic one Arcane rune strips when you dispel yourself or an ally. 30 is about a ward\'s cushion, or 3 seconds of an aura.', 'elements/self+arcane'] });
add('opening', {
  regen: ['Rune regen while Opening is on you, times this.', 'sigil/self+arcane'],
  taken: ['Damage you take while Opening is on you, times this.', 'sigil/self+arcane'],
  disrupt: ['How much harder Arcane strips the magic of someone with Opening on them.', 'sigil/self+arcane'],
});
add('disrupt', {
  shield: ['Concentration Arcane drains from whoever holds a barrier or ward, for each point of its damage.', '+arcane shield/self shield/place shield/area enemy:caster'],
  turretHp: ['How much Arcane damage a turret takes before it breaks. Nothing else harms one.', 'sigil/force +arcane'],
  perCharge: ['Arcane damage that costs a glyph or an orbital ring one charge.', 'sigil/place sigil/area +arcane'],
  perUse: ['Arcane damage that costs whoever it hits one use of their conjured weapon.', 'weapon +arcane enemy:caster'],
  auraSecPerD: ['Seconds an aura or Haste loses for each point of Arcane damage taken.', 'sigil/self +arcane enemy:caster'],
  imbueCut: ['Share of a heal\'s lent resistance that each point of Arcane damage strips.', '+life +arcane'],
  blow: ['How much of an Arcane-carrying weapon\'s physical damage counts as disruption.', 'weapon+arcane'],
});
add('siphon', {
  range: ['How far the wand\'s Siphon reaches for a target.', 'weapon:arcane'],
  pick: ['How near the cursor a body must be for Siphon to take it.', 'weapon:arcane'],
  perSec: ['How much held magic Siphon strips a second.', 'weapon:arcane'],
  every: ['Seconds between Siphon\'s pulls. The total a second changes a little with rounding only.', 'weapon:arcane'],
  runePerD: ['Runes you gain for each point of magic Siphon strips.', 'weapon:arcane'],
});

// ---- Shield and Sigil ----

const FIELDS = 'shield/place shield/area';
const ROCK_WALL = 'shield/place+earth shield/area+earth';
const ICE_WALL = 'shield/place+ice shield/area+ice';
const COATED = ['fire', 'water', 'cold', 'lightning', 'arcane', 'life', 'steam'].map((e) => `shield/place+${e} shield/area+${e}`).join(' ');
const HOLDS = 'sigil/* shield/self+earth shield/place+earth shield/area+earth shield/place+ice shield/area+ice weapon guard';
add('casting', {
  concMax: ['How much Concentration you have. Wards, barriers and Blink all draw on it. In the opening it counts from when you are next given Shield.', 'in:ownstyle shield/*'],
  concRegen: ['Concentration you get back a second.', 'shield/*'],
  concPerRune: ['Concentration in one old Shield rune: what Survive\'s start and Shield power-ups convert at.', 'in:survive shield/*'],
  blinkCost: ['Concentration a Blink costs.', 'shield/force'],
  wardGeneral: ['Concentration a plain ward (Shield alone) drains for each point of damage it turns away.', 'shield/self'],
  wardSpecific: ['Concentration a ward made with elements drains for each point it absorbs.', 'shield/self'],
  barrierLump: ['Concentration raising a barrier costs at once, before it starts draining.', FIELDS],
  barrierBlow: ['Concentration a barrier drains for each point of damage it takes.', FIELDS],
  bindings: ['How many Bindings you have: how many weapons, auras, devices, guards and stone things you can hold at once. In the opening it counts from the next start.', `in:ownstyle ${HOLDS}`],
  surviveBindings: ['Survive: Bindings at the start of a run.', `in:survive ${HOLDS}`],
  bindCooldown: ['Seconds a Binding takes to come back after what it held has ended.', HOLDS],
});
add('structures', {
  rockHp: ['Health of each piece of a stone wall.', ROCK_WALL],
  rockHpPerRune: ['Extra stone wall health for each rune past the first.', ROCK_WALL],
  energyHp: ['Health of a plain barrier piece, which the view and enemies read; barriers really hold as long as your Concentration.', FIELDS],
  energyHpPerRune: ['Extra barrier health for each rune past the first.', FIELDS],
  wallsPerOwner: ['The most wall pieces one wizard can have standing. A technical ceiling; play rarely meets it.', FIELDS],
  arcLen: ['How long the quick wall is (Place, no drag).', 'shield/place'],
  arcMin: ['The nearest to you that quick wall can stand.', 'shield/place'],
  arcZone: ['Pressed this close to you, Place always makes the quick wall and never draws a line.', 'shield/place'],
  arcRadial: ['Pressed further out, how straight toward or away from you the drag must be to still count as the quick wall.', 'shield/place'],
  arcSegs: ['How many pieces the quick wall is made of. Each breaks by itself.', 'shield/place'],
  ringRadius: ['How far from you the closed Shield ring stands.', 'shield/area'],
  ringSegs: ['How many pieces the Shield ring is made of.', 'shield/area'],
  drawnSeg: ['Length of each piece of a wall you draw. Shorter: more pieces, smoother curves.', 'shield/place'],
  rockLife: ['Seconds a stone wall stands.', ROCK_WALL],
  rockLifePerEarth: ['Extra seconds for each further Earth in it.', ROCK_WALL],
  rockCrumble: ['Seconds at the end over which a stone wall crumbles.', ROCK_WALL],
  iceHp: ['Health of each piece of an ice wall.', ICE_WALL],
  iceHpPerRune: ['Extra ice wall health for each rune past the first.', ICE_WALL],
  iceLife: ['Seconds an ice wall stands.', ICE_WALL],
  iceLifePerRune: ['Extra seconds for each further Ice in it.', ICE_WALL],
  iceMeltAway: ['Seconds at the end over which an ice wall melts away.', ICE_WALL],
  spikeScale: ['Damage an ice wall deals to whoever presses against it, every half second.', ICE_WALL],
  iceMelt: ['Fire\'s damage to an ice wall, times this.', `${ICE_WALL} +fire`],
  spikeAura: ['Damage of the Spike aura to enemies close by, every half second, for each Ice rune.', 'sigil/self+ice'],
  wallThickness: ['How thick every wall is, for blocking bodies and for enemies finding a way round.', `${FIELDS} enemy`],
  barrierDetour: ['How long a way round enemies will take before they break through a barrier instead. Higher: they go round more.', `${FIELDS} enemy`],
  fieldBite: ['How hard a barrier made with elements bites the enemies pressing on it, every half second.', COATED],
  waveSpeed: ['How fast a weapon\'s rolling wave travels: the trident\'s slash, the sword\'s crescent, the maul\'s fissure.', 'weapon:water weapon:fire weapon:earth guard:tide'],
  idleDrain: ['Concentration a second each barrier drains just by standing.', `${FIELDS} shield/self`],
  wardDrainMult: ['How many barriers\' worth a ward drains just by being up.', 'shield/self'],
  reserve: ['Concentration left at which your oldest barrier or ward gives way. You can\'t raise one below it.', `${FIELDS} shield/self`],
  wardHp: ['Health of stone armour with one rune; also how much Arcane breaks a ward outright.', 'shield/self'],
  wardHpPerRune: ['Extra stone armour health for each rune past the first.', 'shield/self+earth'],
  wardPerRune: ['How strongly a ward resists each element in it, per rune. 0.67 is about 40 % less with one rune and 57 % with two.', `shield/self ${COATED}`],
  mendPerSec: ['Health a second a ward made with Life gives its wearer.', 'shield/self+life'],
  wardSoftens: ['Share of all damage a plain ward (Shield alone) turns away.', 'shield/self'],
  coatPerRune: ['How much biting each element rune gives a barrier before it is a plain one.', COATED],
  coatBite: ['How much of that each bite uses up.', COATED],
  chargePerArcane: ['How much magic a stone wall with Arcane in it can soak up, per Arcane rune, before it is full.', 'shield/place+earth+arcane shield/area+earth+arcane'],
  chargeRadius: ['How wide such a wall bursts when it breaks.', 'shield/place+earth+arcane shield/area+earth+arcane'],
  hedgeRegen: ['Health a second a living hedge (Shield, Earth and Life) grows back, per Life rune.', 'shield/place+earth+life shield/area+earth+life'],
  hedgeBurn: ['Fire\'s damage to a living hedge, times this.', 'shield/place+earth+life shield/area+earth+life +fire'],
  slabRing: ['How far out stone armour\'s slabs circle. Enemies stop there.', 'shield/self+earth'],
  slabs: ['How many slabs stone armour has. More slabs, each weaker: each blow wears only one.', 'shield/self+earth'],
  slabAllowance: ['How much bigger than what is left of a slab a blow can be and still be stopped whole.', 'shield/self+earth'],
  turretInterval: ['Seconds between a turret\'s shots.', 'sigil/force'],
  turretRange: ['How far a turret sees a target.', 'sigil/force'],
  deviceRadius: ['How far from a device\'s middle an Arcane burst still catches it.', 'sigil/force sigil/place'],
  turretShotCost: ['What a turret\'s shot costs you, as a share of casting the spell yourself.', 'sigil/force'],
  turretShare: ['The most of your rune regen all your turrets together may spend. Past it their shots slow down.', 'sigil/force'],
  glyphArm: ['Seconds before a new glyph can go off.', 'sigil/place'],
  glyphRadius: ['How near an enemy must step to set a glyph off.', 'sigil/place'],
  glyphRearm: ['Seconds before a glyph with charges left can go off again.', 'sigil/place'],
  snareTime: ['Seconds the snare glyph (Sigil alone) holds whoever steps on it.', 'sigil/place'],
  glyphPower: ['Strength of a glyph against placing the same spell by hand.', 'sigil/place'],
  orbitRadius: ['How far from you orbitals circle.', 'sigil/area'],
  orbitSpeed: ['How fast orbitals circle, in turns a second.', 'sigil/area'],
  orbitStrike: ['How near an orbital an enemy must be for it to strike.', 'sigil/area'],
  orbitPower: ['Strength of all the orbitals of one cast together.', 'sigil/area'],
  orbitMax: ['The most orbitals you can have circling.', 'sigil/area'],
  auraTime: ['Seconds an aura lasts, Haste and Opening included.', 'sigil/self'],
  auraRadius: ['How far an aura reaches round you.', 'sigil/self'],
  steamAura: ['Damage of the steam veil on enemies round you, every half second, per Steam rune.', 'sigil/self+steam'],
  auraFriendShare: ['How close a friend must be for your damaging aura to hurt them, as a share of its reach. 0 = never.', 'sigil/self+fire sigil/self+ice sigil/self+lightning'],
  regenAura: ['Health the Life aura gives you and allies near you every half second, per Life rune.', 'sigil/self+life'],
  hasteMult: ['How many times faster you walk, wind up and recover under Haste.', 'sigil/self'],
  shockAura: ['Damage of the Lightning aura\'s zap every half second, per Lightning rune.', 'sigil/self+lightning'],
  weaponUses: ['How many uses a conjured weapon has. A Strike takes one, most Heavies and Specials two.', 'weapon'],
  motes: ['How many motes Sigil alone on Area puts round you.', 'sigil/area'],
  moteRefund: ['How much of a rune each mote gives back when you cast.', 'sigil/area'],
  blinkRange: ['How far a Blink can take you.', 'shield/force'],
  partingPower: ['Strength of the ring a Blink with elements leaves where you stood.', 'shield/force'],
  'reach.earth': ['Reach of the Stone maul.', 'weapon:earth'],
  'reach.life': ['Reach of the Healing hands.', 'weapon:life'],
  'reach.lightning': ['Reach of the Lightning whip.', 'weapon:lightning'],
  'reach.water': ['Reach of the Tide trident.', 'weapon:water'],
  'reach.fire': ['Reach of the Flame sword.', 'weapon:fire'],
  'reach.cold': ['Reach of the Frost spear; its dash goes a multiple of this.', 'weapon:cold'],
  'reach.blade': ['Reach of the Plain blade.', 'weapon:blade'],
});

// ---- weapons and guards ----

const WEAPON: Record<string, string> = { staff: 'bare staff', water: 'Tide trident', life: 'Healing hands', cold: 'Frost spear', lightning: 'Lightning whip', arcane: 'Arcane wand', ice: 'Ice bow', fire: 'Flame sword', earth: 'Stone maul', blade: 'Plain blade' };
/** The same knob for each weapon that has one. */
const perWeapon = (key: string, keys: string, text: (name: string) => string): void => {
  // the plain blade swings on the Flame sword's timings (elements.ts weaponKey)
  const shared = /^(strikeStartup|strikeSnap|heavySnap|sweepSpin)$/.test(key);
  for (const k of keys.split(' ')) notes[`arms.${key}.${k}`] = {
    text: text(WEAPON[k]) + (shared && k === 'fire' ? ' The Plain blade shares it.' : ''), reach: `weapon:${k}${shared && k === 'fire' ? ' weapon:blade' : ''}`, when: 'now',
  };
};
const BLOWS = 'staff water life cold lightning fire earth blade', TIMED = 'fire earth lightning cold water arcane ice';
perWeapon('blowDmg', BLOWS, (n) => `Physical damage of a blow with the ${n}, before its elements.`);
perWeapon('blowKnock', BLOWS, (n) => `How hard a blow with the ${n} knocks its target back.`);
perWeapon('blowHalf', BLOWS, (n) => `Half-width of the ${n}'s Strike, in turns. 0.15 sweeps a bit over a quarter circle.`);
perWeapon('blowReach', BLOWS, (n) => `The ${n}'s Strike reach, as a multiple of its weapon reach.`);
perWeapon('strikeRecovery', 'staff water life cold lightning fire earth arcane ice blade', (n) => `Seconds the ${n} takes from one Strike to being ready again. Lower: faster hitting, so more damage a second.`);
perWeapon('strikeStartup', `${TIMED} life`, (n) => `Seconds from pressing Strike to the ${n} landing. It comes out of the recovery, so the rhythm stays.`);
perWeapon('strikeSnap', `${TIMED} life`, (n) => `Seconds the ${n} still needs after you let go before the Strike lands.`);
perWeapon('heavySnap', TIMED, (n) => `Seconds from letting go of a charged Heavy to the ${n} landing.`);
perWeapon('sweepSpin', 'fire earth lightning water', (n) => `Seconds the ${n}'s Sweep takes to go all the way round.`);
perWeapon('sweepFling', 'lightning', (n) => `How fast the ${n}'s Sweep is already going as it starts. 0 = from rest.`);
const SWEEPERS = 'weapon:staff weapon:water weapon:lightning weapon:fire weapon:earth weapon:blade';
add('arms', {
  heavyScale: ['Strength of a full Heavy, in Strikes: the bare staff\'s shove, the spear\'s dash and the whip\'s lash.', 'weapon:staff weapon:cold weapon:lightning'],
  heavyReach: ['How much further a Heavy reaches than a Strike.', 'weapon:staff weapon:blade weapon:lightning'],
  sweepScale: ['Strength of a Sweep (all round you), in Strikes.', SWEEPERS],
  retreatPush: ['How hard the guardless hop throws you back. 17 is about 2 units.', 'you'],
  hopSafe: ['Seconds of the guardless hop (Shift+RMB) in which nothing can hit you.', 'you'],
  hopGap: ['Seconds after a safe hop before another one protects you. Until then a hop only moves you.', 'you'],
  bladeHeavy: ['Strength of the Plain blade\'s full Heavy, in Strikes.', 'weapon:blade'],
  bladeSweepReach: ['How much further the Plain blade\'s Sweep reaches than its Strike.', 'weapon:blade'],
  strikeCommit: ['Share of a Strike\'s recovery you must sit through before a spell or Retreat may cut it short.', 'weapon'],
  bowRaise: ['Seconds the Ice bow needs before its first arrow, when it isn\'t already drawn.', 'weapon:ice'],
  bowLinger: ['Seconds the Ice bow stays drawn after a shot.', 'weapon:ice'],
  bowAimReach: ['How much of its range the Ice bow watches: aim at an enemy within it and the bow is already drawn.', 'weapon:ice'],
  bowAimSide: ['How far off your aim that enemy may be.', 'weapon:ice'],
  chargeStage2: ['Seconds of holding before a Heavy reaches its second stage (half power).', 'weapon'],
  blowPayload: ['How hard a weapon\'s elements land in a blow, as a share of a spell\'s hit.', 'weapon:water weapon:cold weapon:lightning weapon:fire weapon:earth weapon:life'],
  deepRune: ['What each further rune of a weapon\'s main element adds, in runes\' worth of damage. Higher: all-in weapons get stronger.', 'weapon'],
  wideShare: ['What each rune of a weapon\'s other elements adds, in runes\' worth of damage. Higher: mixed weapons get stronger.', 'weapon'],
  waveScale: ['Strength of the rolling Heavies: the trident\'s slash, the sword\'s crescent and the maul\'s fissure.', 'weapon:water weapon:fire weapon:earth'],
  tideHalf: ['Half-width of the trident\'s rolling slash.', 'weapon:water'],
  tideRange: ['How far the trident\'s slash rolls.', 'weapon:water'],
  fireHalf: ['Half-width of the Flame sword\'s rolling crescent.', 'weapon:fire'],
  fireRange: ['How far the Flame sword\'s crescent rolls.', 'weapon:fire'],
  quakeHalf: ['Half-width of the maul\'s fissure.', 'weapon:earth'],
  quakeRange: ['How far the maul\'s fissure runs.', 'weapon:earth'],
  linkRange: ['How far the Healing link holds before it snaps.', 'weapon:life'],
  linkPick: ['How near the cursor an ally must be for the Healing link to take them.', 'weapon:life'],
  linkHeal: ['Health a second the Healing link gives.', 'weapon:life'],
  linkUses: ['Uses a second the Healing link costs.', 'weapon:life'],
  chargedBolt: ['Strength of the Arcane wand\'s fully charged bolt.', 'weapon:arcane'],
  boltSpeed: ['How fast the Arcane wand\'s bolts fly.', 'weapon:arcane'],
  dashMult: ['How far the Frost spear\'s dash goes, in spear lengths.', 'weapon:cold'],
  lashJumps: ['How many more enemies the whip\'s Heavy jumps to.', 'weapon:lightning'],
  lashJump: ['How far each of those jumps reaches.', 'weapon:lightning'],
  javelinUses: ['Uses the Frost spear\'s javelin costs.', 'weapon:cold'],
  javelinSpeed: ['How fast the javelin flies.', 'weapon:cold'],
  pin: ['Seconds the javelin pins its target to the spot.', 'weapon:cold'],
  frostRadius: ['How wide the ice is where the javelin lands.', 'weapon:cold'],
  boltScale: ['Strength of the Arcane wand\'s quick bolt.', 'weapon:arcane'],
  siphonMult: ['Rune regen while you hold Siphon at nothing, times this.', 'weapon:arcane'],
  siphonUses: ['Uses a second Siphon costs.', 'weapon:arcane'],
  arrowScale: ['Strength of the Ice bow\'s quick icicle.', 'weapon:ice'],
  arrowSpeed: ['How fast the Ice bow\'s icicles fly.', 'weapon:ice'],
  arrowLife: ['Seconds a quick icicle flies. With its speed, this is the bow\'s range.', 'weapon:ice'],
  lanceScale: ['Strength of the Ice bow\'s fully drawn icicle. It goes through everyone in its line.', 'weapon:ice'],
  lanceRadius: ['How wide that icicle is at a full draw.', 'weapon:ice'],
  lanceLife: ['Seconds that icicle flies at a full draw.', 'weapon:ice'],
  hailScale: ['Total strength of the Ice bow\'s Hail on someone who stays in it.', 'weapon:ice'],
  hailRange: ['How far off you can call Hail.', 'weapon:ice'],
  hailRadius: ['How wide Hail\'s circle is.', 'weapon:ice'],
  hailFuse: ['Seconds of warning before Hail falls.', 'weapon:ice'],
  hailFall: ['Seconds Hail falls for.', 'weapon:ice'],
  hailPulses: ['How many hits Hail\'s strength is split over.', 'weapon:ice'],
  auraRange: ['How near allies must be for Mend (Healing hands, held Special) to heal them.', 'weapon:life'],
  auraHeal: ['Health a second Mend gives each ally, with one rune.', 'weapon:life'],
  auraUses: ['Uses a second Mend costs.', 'weapon:life'],
  auraWalk: ['How fast you walk while mending, as a share of walking speed.', 'weapon:life'],
  carryWalk: ['Walking speed while you carry a weapon, times this; a guard costs the same again.', 'weapon guard'],
  retreatRecovery: ['Seconds after a guard\'s Retreat before you can Retreat or Defend again.', 'guard'],
  parryMirror: ['Seconds the Mirror buckler\'s parry window lasts.', 'guard:mirror'],
  parry: ['Seconds every other guard\'s parry window lasts. Higher is easier.', guards('mirror')],
  blockMirror: ['Half-width of the Mirror buckler\'s block, in turns.', 'guard:mirror'],
  blockBulwark: ['Half-width of the Bulwark\'s block, in turns.', 'guard:bulwark'],
  block: ['Half-width of every other guard\'s block, in turns.', guards('mirror bulwark')],
  blockWalk: ['Walking speed while blocking, times this. The Mirror doesn\'t slow you; the Bulwark has its own.', guards('mirror bulwark')],
  bulwarkBlockWalk: ['Walking speed while blocking with the Bulwark, times this.', 'guard:bulwark'],
  bulwarkWalk: ['Walking speed while carrying the Bulwark at all, times this.', 'guard:bulwark'],
  backstep: ['How far the Mirror buckler\'s Retreat takes you.', 'guard:mirror'],
  shoveStep: ['How far the Bulwark\'s Shove step takes you.', 'guard:bulwark'],
  flameStep: ['How far the Ember targe\'s Flame step takes you.', 'guard:ember'],
  iceSlide: ['How far the Rime guard\'s Ice slide takes you.', 'guard:rime'],
  blink: ['How far the Spark ring\'s Retreat blinks you. The Blink spell has its own range.', 'guard:spark'],
  surge: ['How far the Tide shield\'s Surge takes you.', 'guard:tide'],
  phase: ['How far the Prism\'s Phase takes you.', 'guard:prism'],
  seedStep: ['How far the Leaf\'s Seed step takes you.', 'guard:leaf'],
  shoveRange: ['How far in front the Bulwark\'s Shove step hits.', 'guard:bulwark'],
  shoveKnock: ['How hard it knocks them back.', 'guard:bulwark'],
  shoveStun: ['Seconds it stuns them.', 'guard:bulwark'],
  phaseTime: ['Seconds the Prism\'s Phase lets you pass through bodies.', 'guard:prism'],
  flameLine: ['Seconds the fire line behind a Flame step burns.', 'guard:ember'],
  spark: ['Seconds the spark left by the Spark ring\'s blink waits for someone.', 'guard:spark'],
  seedHeal: ['Seconds the healing bloom left by a Seed step stays.', 'guard:leaf'],
  regrowth: ['Health a second carrying the Leaf gives you.', 'guard:leaf'],
  leafBlockHeal: ['Health a second allies near you get while you block with the Leaf.', 'guard:leaf'],
  leafParryHeal: ['Health you and allies near you get from a Leaf parry.', 'guard:leaf'],
  leafRange: ['How near those allies must be.', 'guard:leaf'],
  rimeChill: ['How much a melee attacker is chilled when a Rime guard blocks them.', 'guard:rime'],
  sparkBlock: ['How much faster the Spark ring wears out from blocking than other guards.', 'guard:spark'],
  emberWater: ['How much faster Water wears out the Ember targe.', 'guard:ember'],
  emberDouseMin: ['The least a blocked Water shot counts for against the Ember targe, before that multiplier.', 'guard:ember'],
  tideShove: ['How hard a Tide shield\'s block shoves a melee attacker back.', 'guard:tide'],
  spikeStab: ['How hard the Spike kite\'s block stabs a melee attacker.', 'guard:spike'],
  spikeTouch: ['How hard it stabs one who gets past the block, from any side.', 'guard:spike'],
  spikeBurstRange: ['How far the spikes of a Spike kite parry reach.', 'guard:spike'],
  spikeBurstHalf: ['Half-width of those spikes, in turns.', 'guard:spike'],
  spikeBurstScale: ['How hard those spikes hit.', 'guard:spike'],
  spikeStep: ['How far the Spike kite\'s Retreat takes you.', 'guard:spike'],
  spikeCaltropR: ['How wide the caltrops are that the Spike kite leaves.', 'guard:spike'],
  spikeCaltropLife: ['Seconds those caltrops stay.', 'guard:spike'],
  bashRange: ['How near an attacker must be for a Bulwark parry to floor them.', 'guard:bulwark'],
  bashKnock: ['How hard that parry knocks them back.', 'guard:bulwark'],
  flameBurstRange: ['How far the flames of an Ember targe parry reach.', 'guard:ember'],
  flameBurstHalf: ['Half-width of those flames, in turns.', 'guard:ember'],
  rimeFreeze: ['Seconds a Rime parry freezes a melee attacker.', 'guard:rime'],
  dischargeJumps: ['How many enemies a Spark ring parry zaps.', 'guard:spark'],
  dischargeRange: ['How near those enemies must be.', 'guard:spark'],
  dischargePower: ['How hard each of those zaps hits. The Discharge spell has its own.', 'guard:spark'],
  tideWaveRange: ['How far the wave of a Tide shield parry reaches.', 'guard:tide'],
  tideWaveHalf: ['Half-width of that wave, in turns.', 'guard:tide'],
  tideWaveKnock: ['How hard that wave shoves.', 'guard:tide'],
  surgeReach: ['How far in front the wave of a Tide shield\'s Surge hits.', 'guard:tide'],
  surgeHalf: ['Half-width of that wave, in turns.', 'guard:tide'],
  surgeKnock: ['How hard that wave shoves.', 'guard:tide'],
  iceSlidePush: ['How hard you are pushed into an Ice slide, for each unit of its distance.', 'guard:rime'],
  sparkRadius: ['How wide the spark is that the Spark ring\'s blink leaves.', 'guard:spark'],
  mixShare: ['How much of another element\'s resistance each of its runes brings to a guard. 0.5 = two runes bring all of it.', 'guard'],
  coatScale: ['How hard the extra elements in a guard bite an attacker.', 'guard'],
  runeSize: ['Extra guard health and Retreat distance for each rune past the first.', 'guard'],
  resStatus: ['How high a guard\'s resistance must be to also stop that element\'s burn, chill or stun.', 'guard'],
  prismBlock: ['Share of Arcane damage a raised Prism turns away.', 'guard:prism'],
  chargeMax: ['The most a Prism can store from what it blocks.', 'guard:prism'],
  chargeFade: ['How much of that fades each second once you lower it.', 'guard:prism'],
  lanceMin: ['The least a Prism must have stored to fire its lance when lowered.', 'guard:prism'],
  lanceBase: ['Damage of the Prism\'s lance before what it stored.', 'guard:prism'],
  lanceRange: ['How far the Prism\'s lance reaches.', 'guard:prism'],
  lanceWidth: ['How wide the Prism\'s lance is.', 'guard:prism'],
  specialRune: ['Extra Mend healing for each rune in the Healing hands past the first.', 'weapon:life'],
  blessRate: ['How much resistance each other element in a heal lends the one healed.', '+life'],
  blessDecay: ['Share of that lent resistance that fades each second.', '+life'],
  blessFade: ['A flat amount that fades each second as well, so it does end.', '+life'],
  ...Object.fromEntries((['mirror', 'bulwark', 'ember', 'rime', 'spark', 'tide', 'prism', 'leaf', 'spike'] as const).map((g) => [`hp.${g}`,
    [`How much the ${GUARD_LABEL(g)} takes before it breaks, with one rune.`, `guard:${g}`, 'now'] as const])),
});

// ---- bodies, enemies, modes ----

add('body', {
  wizardHp: ['Every wizard\'s health.', 'you', 'spawn'],
  wizardRadius: ['How big a wizard is, for being hit and for squeezing past things.', 'you', 'spawn'],
  walkSpeed: ['How fast wizards walk, in units a second. Haste, slows and carrying multiply it.', 'you'],
  castWalk: ['How fast you walk while holding or charging a spell, as a share of walking speed. 0 = rooted, 1 = no slow-down.', 'you'],
  dummyHp: ['Health of a practice dummy.', 'enemy:dummy', 'spawn'],
  dummyRadius: ['How big a practice dummy is.', 'enemy:dummy', 'spawn'],
  dummyResetAfter: ['Seconds without a hit before a practice dummy heals up.', 'enemy:dummy'],
  friction: ['How quickly wizards reach the speed they want and stop again. Higher is snappier; 1 is instant.', 'you'],
});
add('nav', {
  windowW: ['How wide an area round each wizard enemies can find a path in. Outside it they walk straight at you.', 'enemy', 'room'],
  windowH: ['How deep that area is.', 'enemy', 'room'],
  windowSnap: ['The steps that area moves in as you walk. A cost knob, not a feel one.', 'enemy', 'room'],
});
add('waves', {
  firstLull: ['Seconds before the first wave.', 'in:waves enemy'],
  lull: ['Seconds to prepare before each later wave.', 'in:waves enemy'],
  breather: ['Seconds after a wave is cleared, or you all fall, before the next lull.', 'in:waves enemy'],
  spawnEvery: ['Seconds between enemies coming out of the same portal. Lower: they arrive in a clump.', 'in:waves enemy'],
});
add('campaign', {
  regen: ['Your rune regen in the infirmary\'s and battery\'s own rooms, in place of Rune regen. The joined-up opening doesn\'t use it.', 'in:campregen you'],
  hardy: ['How many times the usual health wizards have in the infirmary\'s, battery\'s and flame\'s own rooms. The joined-up opening doesn\'t use it.', 'in:hardy you', 'room'],
});
add('perks', {
  rallyTime: ['Seconds standing by a downed ally to get them up.', 'in:rally you'],
  rallyDrain: ['Seconds of that progress a hit on you takes away.', 'in:rally you'],
  rallyDrainGap: ['Shortest time between two such setbacks.', 'in:rally you'],
  rallyRange: ['How close to the downed ally you must stand.', 'in:rally you'],
  rallyHp: ['Share of their health an ally gets up with.', 'in:rally you'],
  echoDelay: ['Echo: seconds after a spell before its free second copy goes off.', 'in:survive spell'],
  echoKeyWeight: ['Echo: how many times likelier it is to be offered before a big wave.', 'in:survive you'],
  lingerLife: ['Lingering: how many times longer what you place lasts.', 'in:survive */place'],
  lingerSize: ['Lingering: how many times wider what you place is.', 'in:survive */place'],
  quickstep: ['Quickstep, each time you take it: how much faster you walk, wind up and recover.', 'in:survive you'],
  glassDmg: ['Glass heart, each time: how much more damage you deal.', 'in:survive spell weapon'],
  glassHp: ['Glass heart, each time: the share of your health you give up.', 'in:survive you'],
  wellspring: ['Wellspring, each time: how much faster your runes come back.', 'in:survive you'],
});

/** The same line for each enemy that has the number. */
const ENEMY: Record<string, [string, When?]> = {
  hp: ['Health of each {n}. Bigger bodies are also harder to chill, stun and floor.', 'spawn'],
  speed: ['How fast a {n} walks, in units a second. A wizard walks 4.2.'],
  damage: ['Damage of a {n}\'s attack.'],
  windup: ['Seconds of warning before a {n}\'s attack lands. Lower is harder to dodge.'],
  cooldown: ['Seconds a {n} waits after an attack before the next.'],
  reach: ['How near a {n} must be before it starts its attack.'],
  knockback: ['How hard a {n}\'s attack throws you.'],
  slamRadius: ['How wide the {n}\'s slam hits.'],
  slamSpeed: ['How fast the slam\'s shockwave rolls out from its fists.'],
  sight: ['How far off a {n} sees an enemy and goes for it.'],
  'bolt.speed': ['How fast the {n}\'s arrows fly.'],
  'bolt.keepAway': ['How far from you a {n} tries to stay.'],
  'grab.dashSpeed': ['How fast the {n} lunges to grab you.'],
  'grab.dashTime': ['Seconds that lunge lasts. With its speed, this is how far it reaches.'],
  'grab.dragSpeed': ['How fast a {n} drags you away.'],
  'grab.hold': ['Seconds a {n} can hold you.'],
  'grab.breakDamage': ['Damage a {n} must take to let go.'],
  'guard.half': ['Half-width of the {n}\'s shield, in turns. 0.18 covers about a third of the way round.'],
  'guard.turnRate': ['How fast a {n} turns its shield to face you, in turns a second. Lower: easier to get round.'],
  fireMult: ['Fire damage a {n} takes, times this. 0 = none.'],
  coldMult: ['Cold and Ice damage a {n} takes, and how fast it chills, times this.'],
  soakDamage: ['Extra damage a {n} takes when it first gets wet.'],
};
for (const a of ARCHETYPES) for (const [k, [text, when]] of Object.entries(ENEMY)) {
  notes[`enemy.${a.id}.${k}`] = { text: text.replaceAll('{n}', a.name.toLowerCase()) + (a.bolt && k === 'damage' ? ' Its arrows also scale with Arcane damage.' : ''), reach: `enemy:${a.id}`, when: when ?? 'now' };
}

function cap(s: string): string { return s[0].toUpperCase() + s.slice(1); }
function GUARD_LABEL(g: string): string { return ({ mirror: 'Mirror buckler', bulwark: 'Bulwark', ember: 'Ember targe', rime: 'Rime guard', spark: 'Spark ring', tide: 'Tide shield', prism: 'Prism', leaf: 'Leaf', spike: 'Spike kite' } as Record<string, string>)[g]; }
/** Every guard but these, as tokens. */
function guards(but: string): string { return ['mirror', 'bulwark', 'ember', 'rime', 'spark', 'tide', 'prism', 'leaf', 'spike'].filter((g) => !but.split(' ').includes(g)).map((g) => `guard:${g}`).join(' '); }

export const noteOf = (id: string): Note | undefined => notes[id];
export const noteIds = (): string[] => Object.keys(notes);

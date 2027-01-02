/**
 * Every gameplay number in one place, in seconds and world units (converted to ticks where
 * used).
 */
import type { Element } from '@wizard-sim/rules';

export const T = (seconds: number): number => Math.round(seconds * 60);

/**
 * The battery's crystal giving out (sim/src/battery-waves.ts), in s unless said. After the lesson its flow (a defence's
 * share of R) falls by `step` with each group beaten, easing over `ease`. The field is clear for a `breath`, `shut` into
 * which the defences have shut and let go, then it bursts, for `burst`; the gate's fire is out after `gutter`. `surge` after the burst its Fire sets out for every wizard,
 * each `stagger` after the one before, and lands `land` later (the picture's beats: client infusion-beats.ts): a pool of
 * your own, `own` runes deep. `through`: before a fight on foot starts over. The dead crystal takes Fire once the sergeant
 * has begun to ask for it, or after `wait`; within `see` u of it the prompt shows, and an arrow from further. `relit`
 * after the touch its flow is full again and the defences can be possessed.
 */
export const WELL = { step: 0.25, ease: 1, breath: 2.8, shut: 0.6, burst: 1.4, gutter: 1.4, surge: 1.4, land: 3.3, stagger: 0.3, own: 1, through: 2, wait: 6, see: 14, relit: 4.6 } as const;

/**
 * The campaign's early going. `regen`: your own pools' R in a campaign area, far under the arenas' (at their rate a
 * single element is spammy). `hardy`: wizards there have this many times BODY.wizardHp (the number beside the keys says so), so
 * the first fights from your own hands, with no healing yet, aren't brutal. `sigil`: the Bindings you start the route
 * with (the rest of the game has CASTING.bindings). `life`: the Life you bring from the infirmary (stop 1), a pool of
 * your own from then on. `water`, `cold`: the same of the Water the dry basin's well gives, and of the harbor's Cold.
 * `openingRegen`: R all through the opening, whose fights are tuned for it, and `guns`: R of a battery defence with a full
 * well, whatever RUNES.regen is. why: design/2026-12-28-half-a-rune-a-second, design/2026-12-29-numbers-from-an-evening
 */
export const CAMPAIGN = { regen: 0.25, openingRegen: 0.8, guns: 0.5, hardy: 2, sigil: 1, life: 1, water: 1, cold: 1, lightning: 1, earth: 1, arcane: 1 } as const;

/**
 * Rune pools, about 4 per element. Regen is one shared budget: `regen` runes a second in total, shared equally among
 * the pools that aren't full, an empty one taking emptyShare shares (world.ts regenRate).
 */
export const RUNES = {
  // Ice (Water + Cold combined) has no pool of its own: its runes come from Water's and Cold's.
  // Water and Cold hold 5 so a full queue of Ice fits (an Ice is a Water and a Cold)
  // Shield and Sigil are casting styles, not pools (max 0): CASTING gives their Concentration and Bindings.
  max: { water: 5, life: 4, shield: 0, cold: 5, lightning: 4, arcane: 4, sigil: 0, fire: 5, earth: 4, ice: 0, steam: 0 } as Record<Element, number>,
  /** R: runes per second in total, shared among the seven element pools that aren't full. why: design/2026-12-29-numbers-from-an-evening */
  regen: 0.6,
  /** An empty pool (under a whole rune) takes this many shares of R; every other pool that isn't full takes one (world.ts regenRate). */
  emptyShare: 2,
  /** Seconds after you and an enemy last hit each other that you count as fighting (fighting.ts): only then do queued runes come back before their cast, and otherwise Concentration comes back faster (CASTING.concQuiet). 0: never. */
  fightFor: 5,
  /** Survive starts weak: this many runes per element (Concentration: that many times CASTING.concPerRune; Bindings: CASTING.surviveBindings). */
  surviveStart: 2,
};

/**
 * The one charge rule: every charged cast (the Rock and the heal-stone, the Arcane nova and burst) charges fully in
 * fullSec x sqrt(n) s for n runes (0.4 s for one, 0.9 s for five), and spends only the share it charged: minShare at a
 * tap, up to all of the runes. Strength scales with the same share (the Rock's 0.5 + 0.5 x charge always did).
 * why: code/2026-12-21-arcane-casts
 */
export const CHARGE = {
  /** Seconds a one-rune cast takes to charge fully; n runes take this x sqrt(n) (more runes charge slower, not in proportion). */
  fullSec: 0.4,
  /** The same for an Arcane ring or burst: you charge it walking slowly among enemies, so full pays well over a tap. */
  arcaneSec: 0.6,
  /** The share of its runes (and of its strength and size) a tap spends: the Rock has thrown at half strength since it charged; a cast with no charge is not free. */
  minShare: 0.5,
  /** A nova's or burst's reach at a tap, as a share of full (its strength is the share itself). */
  minReach: 0.6,
};

/**
 * Dispel (Arcane on yourself or an ally): it strips held magic by amount, as a hit's disruption D does (DISRUPT), with no
 * damage and no regen. why: code/2026-12-21-arcane-casts
 */
export const DISPEL = {
  /** Points of D a rune of Arcane strips: a rune takes about a ward's cushion (15 Concentration), 3 s of an aura, 3 uses of a weapon, 60 % of an imbue; the 4-rune pool takes all of it. */
  perRune: 30,
};

/**
 * Opening (Sigil + Arcane on yourself or an ally): a Binding while it lasts (STRUCT.auraTime), field runes regenerate
 * faster, the opened wizard takes more damage, the magic held on them is easier to disrupt, and no ward holds on them.
 * why: code/2026-12-21-arcane-casts
 */
export const OPENING = {
  /** Rune regen multiplier while open: a sustained 1.5x over a whole aura (STRUCT.auraTime), not a 2x burst, so the price is a whole aura of exposure. */
  regen: 1.5,
  /** What each hit on an opened wizard also costs whoever opened it: this share of the hit as it was before any ward, and no ward stops it. */
  share: 0.25,
  /** You open a friend, and keep them open, from within this far (u): about a screen, so you are in the same fight. */
  range: 20,
  /** Disruption against the magic held on an opened wizard, a multiple of D (so a dispel cast on them lands harder too). */
  disrupt: 1.5,
};

/**
 * Shield and Sigil as casting styles (docs/ideas/casting-styles.md). All placeholders (the lead's first pass).
 * Concentration is a per-player pool held against pressure; Bindings are discrete slots held by made things.
 * A mode or the party that speaks in the old rune units for Shield (Survive's start, a power-up) converts at concPerRune. why: code/2026-12-21-concentration-and-bindings
 */
export const CASTING = {
  /** Concentration's size: about a player's HP (docs/ideas/casting-styles.md). */
  concMax: 100,
  /** Concentration regained a second, its own pool apart from the rune budget (full in 20 s). why: design/2026-12-27-concentration-comes-back-slower */
  concRegen: 5,
  /** The same while you aren't fighting (fighting.ts, RUNES.fightFor). why: design/2026-12-30-one-test-for-a-fight */
  concQuiet: 15,
  /** One old Shield rune is this much Concentration, so the drain rates (STRUCT.idleDrain...) keep their feel. */
  concPerRune: 25,
  /** Blink's lump of Concentration: two in a row from a full pool, then one every 8 s. why: design/2026-12-26-blink-costs-more */
  blinkCost: 40,
  /** A trial, off at 0: Concentration a Blink costs for each u past blinkNear, on top of blinkCost. One you can't pay for in full is refused. why: design/2026-12-31-a-blink-priced-by-distance */
  blinkPerU: 0,
  /** Where a Blink is priced by distance: the u that blinkCost covers. */
  blinkNear: 12,
  /** A trial: what a Blink can't go through. 0: nothing but thorns and a roof's walls, 1: rock and walls, 2: big enemies and those with shields too. why: design/2026-12-31-a-blink-priced-by-distance */
  blinkStops: 0,
  /**
   * A trial, off at 0: a Blink's elements go off where it lands, not where you stood, and the stronger the farther it went: from
   * partingPower at blinkChargeNear u (and nearer) to this much at blinkChargeFar. why: design/2026-12-31-a-blink-to-charge-with
   */
  blinkCharge: 0,
  blinkChargeNear: 6, blinkChargeFar: 20,
  /** A trial, off at 0: Concentration back for each enemy the elements of a Blink hit, up to what that Blink cost. */
  blinkBack: 0,
  /** With it, off at 0: s in which you can't Blink again, for each enemy hit so, and the most it comes to. It doesn't hold you in a grabber's claws. */
  blinkLock: 0, blinkLockMax: 4,
  /** With that, off at 1: how fast you walk while it lasts, as a share of your usual speed. Haste doesn't help. why: design/2027-01-01-slow-after-a-charge */
  blinkLockPace: 1,
  /** A general ward (Shield alone on yourself) drains 1 Concentration a point of damage it turns away: Concentration is about a player's HP, so it trades 1 for 1. */
  wardGeneral: 1,
  /** A specific ward (Shield + elements) drains this much for each point of its own elements that gets through it: at 1, what is left of a hit is split evenly between Concentration and health. why: design/2026-12-23-wards-count-every-rune */
  wardSpecific: 1,
  /** What a Cold or Water rune costs a ward, as damage: a full rune's worth, though they deal less, as the ward stops their effect too. why: design/2026-12-23-wards-stop-effects-too */
  wardRune: 10,
  /** Concentration an elemental ward costs its caster when raising it clears its wearer of what it guards against (soaked, burning, chilled or frozen); never below the reserve. why: design/2026-12-26-wards-and-fire-clear-you */
  wardClears: 10,
  /** Raising a barrier or force field costs this lump at the cast (the cast needs Concentration above reserve + lump): walls are not free to spam. */
  barrierLump: 15,
  /** A barrier then drains half a point for each point of a blow it takes, on top of the idle drain: cheaper than a ward's 1 for 1, since enemies can walk round it. why: design/2026-12-28-walls-spread-thin */
  barrierBlow: 0.5,
  /** Bindings a wizard has: three, so a prepared wizard can hold a weapon, an aura and a device. */
  bindings: 3,
  /** Survive starts with two (it replaces RUNES.surviveSigil). */
  surviveBindings: 2, // was 1; walls, stone armour and guards hold one too since step 2, so one left Survive with a single creation at a time
  /** Seconds a Binding takes to come back once what it held has ended (spent, broken, dismissed or timed out). */
  bindCooldown: 4,
};

/**
 * Arcane's disruption of held magic (docs/world/elements.md, Arcane). A hit's disruption D is its Arcane runes' share of the hit
 * times its damage (walls.ts disruptOf). The lead's first-pass numbers. why: code/2026-12-21-disruption
 */
export const DISRUPT = {
  /** Barriers and wards are weak to Arcane: the holder's Concentration drains this much more a point of D, on top of the per-kind drain. */
  shield: 0.5, // lead first pass: 1.0 let one archer bolt (one Arcane rune, 16) take 16 Concentration from a warded wizard, 20 with the barrier drain; half keeps Arcane the shield-breaker without archers erasing shields
  /** D from each Arcane rune of a spell, times its form's number, whatever else is in the spell; anything else with Arcane in it (GEAR) disrupts by its damage. */
  perRune: 12,
  /** A turret has this much HP, lost a point per D (nothing else harms a device): four hits of one Arcane rune. */
  turretHp: 60,
  /** A glyph or orbital ring loses one charge per this much D (at least one an Arcane hit). */
  perCharge: 15,
  /** A held weapon loses one use per this much D landing on its wielder. */
  perUse: 10,
  /** An aura or Haste loses this many seconds of what is left per point of D. */
  auraSecPerD: 0.1,
  /** An imbue (a heal's lent resistance) loses this share of its strength per point of D: a 16-damage bolt takes a third. */
  imbueCut: 0.02,
  /** A blow of a weapon with Arcane in it adds this share of its (resisted) physical damage as D, times Arcane's share of the weapon's runes: a little, since the wand's bolts and the glyphs are the real disruptors. why: code/2026-12-21-arcane-gear */
  blow: 0.5,
};

/**
 * World spells (weather.ts): the weather a caster calls over the fight. Every strength is given for one rune and for four; between and
 * beyond them it grows by less with each rune (weather.ts grow). First guesses, none of them played.
 * why: design/2026-12-30-weather-over-the-fight
 */
export const WEATHER = {
  /** s that Shift + Space is held before the weather turns; let go within `tap` it is Self. s that a weather lasts, and u from its caster that it reaches. */
  cast: 2, tap: 0.25, lasts: 30, reach: 40,
  /** Arcane in a mix gathers it: the share of the reach that is left, and what each other rune in it then counts for. */
  gather: 0.5, gathered: 1.5,
  /** Runes of other weather that one Arcane of a clear sky takes away. */
  clears: 2,
  /** Rain: how soaked it keeps you; s it takes to get there; the share of a burn it puts out each second, times that soak; and how many times as fast a burning floor goes out in it. */
  rain: { one: 0.4, four: 1 }, soaks: 2, dampens: 0.8, floorOut: 4,
  /** The Stillness: the share of time it takes away. Arcane in it gives the party's runes this share of that back, a rune. */
  still: { one: 0.25, four: 0.5 }, runesBack: 0.5,
  /** Drought: the share of a burn that jumps to whoever touches the burning, u between them that still counts as touching, and soak it dries a second. */
  drought: { one: 0.4, four: 0.8 }, touch: 0.45, dries: 0.25,
  /** Storm: bolts a second drawn to a body. For each, `atRandom` more come down anywhere in the fight. Damage, u round it, and s between the mark and the bolt. A wet body is `wet` more times as likely to draw one, a big one `tall` more. */
  storm: { one: 0.167, four: 0.5 }, bolt: { damage: 30, r: 0.9, ahead: 0.8, wet: 2, tall: 1.5 },
  /** Rockfall: the same with rocks. */
  rocks: { one: 0.25, four: 0.667 }, rock: { damage: 35, r: 1.3, ahead: 1.2 },
  /** Bolts or rocks that come down at random for each one meant for somebody, and how far from somebody in the fight they fall, u. */
  atRandom: 2, spread: 11,
  /** Bloom: the share of full health it heals a second. */
  bloom: { one: 0.02, four: 0.05 },
  /** Hail: damage a second. */
  hail: { one: 1.5, four: 4 },
  /** Fog: 1 over the distance (u) within which an enemy can still pick you out. */
  fog: { one: 0.1, four: 0.143 },
  /** Clear sky: disruption (DISRUPT) a second to all held magic. */
  clear: { one: 4, four: 10 },
};

/**
 * Siphon (the Arcane wand's held Special, shift + left mouse). Aimed at a body holding strippable magic it disrupts that
 * magic and turns what it strips into rune regen; aimed at nothing you stand rooted and your runes regenerate faster.
 * First-pass numbers. why: code/2026-12-21-arcane-gear
 */
export const SIPHON = {
  /** How far from you a target can be, and how near the cursor (beyond its own radius): a short reach, so it is a close-quarters tool. */
  range: 7, pick: 0.9,
  /** D a second on the target: a ward's whole 60 HP of cushion in about 5 s at DISRUPT.shield, an aura's 15 s in 7.5 s, a weapon's 2 uses a second. */
  perSec: 20,
  /** How often the D lands (s): a chunk of 2 D, so an aura's rounding to ticks still loses time. */
  every: 0.1,
  /** Runes handed to the pools that are not full per point of D stripped: 20 D a second is 1 rune a second, about the base regen of one pool. */
  runePerD: 0.05,
};

/** Cast rhythm: a property of the spell, not of the keys. */
export const RHYTHM = {
  /** Two Sigil presses with no free Binding within this many seconds are a double-tap: dismiss what's under the cursor, or recall your oldest. */
  dryTap: 0.4,
  // seconds, plus windupPerRune for each rune in the spell (the 3D view draws the windup, view3d/fx/windup.ts)
  windup: 0.08,
  windupPerRune: 0.03,
  recovery: 0.18,
  /** A Place drag counts once the cursor moved this far while held. */
  dragMin: 1.0,
  /** Channels (beams, sprays, arcs) are free for this long, then cost upkeep (no pool goes below zero: a dry one ends the channel). */
  naturalChannel: 2.5,
  /** Let go of a channel sooner and the unused share of naturalChannel comes back in runes, but at least this share of the spell is spent: its first tick already lands a carried burst or an arc's zap. why: design/2026-12-26-held-spells-give-runes-back */
  channelLeast: 0.25,
  upkeep: 0.4, // runes per second for each rune in the spell, from that rune's element, past the natural duration
  /** A cast pressed while busy waits this long after the current one finishes (it waits through a whole recovery). */
  castBuffer: 0.3,
  /** A weapon Heavy (hands.ts) charges up to this long; spells charge by CHARGE. */
  chargeMax: 1.0,
};

/**
 * A spell's damage per rune of an element, before its form's number (SHAPES: rockFull, ringPower...): 10 is a plain rune, and the
 * more an element does besides damage the lower it sits. why: design/2026-12-23-element-times-form
 */
export const DAMAGE: Record<Element, number> = {
  water: 4, life: 0, shield: 0, cold: 5, lightning: 10, arcane: 9, sigil: 0, fire: 6, earth: 10,
  ice: 24, // one Ice is two runes, a Water and a Cold: above Lightning's pair, under Fire's with its burn
  steam: 0, // never in a payload: a Steam rune hits as a Water and a Fire, scalding (elements.ts payloadCounts)
};
/**
 * The same for what hits with an element but isn't a spell or a thing one makes: weapons, guards, spells on yourself and
 * enemies' arrows. Weapons differ on purpose (ARMS.deepRune). A Steam rune's two parts are scaled by STATUS.steamDamage.
 * why: design/2026-12-23-orbs-and-auras-on-the-baseline
 */
export const GEAR: Record<Element, number> = {
  water: 4, life: 0, shield: 0, cold: 5, lightning: 10, arcane: 16, sigil: 0, fire: 6, earth: 28, ice: 16, steam: 0,
};
export const COMBAT = {
  healPerLife: 14,
  /** Per-second damage of a beam or spray = per-hit damage x this. */
  channelRate: 1.0,
  /** Channels build statuses (chill, wet, burn) this many times faster than per-second hits would. */
  channelStatus: 3,
  /** Sprays: share of the damage each body behind the nearest one takes (1 = everyone takes it all). */
  sprayFalloff: 0.6,
  /**
   * Each extra rune of a spell's lead element adds this many times the first rune's damage. A mixed-in rune adds a whole one,
   * so above 1 doubling up pays a little more. A channel's too: its runes are paid for every second (rhythm.upkeep), so they buy power, not time.
   * why: design/2026-12-23-a-doubled-rune-counts-more
   */
  formScaling: 1.2,
};

/**
 * Friendly fire: the share of each part of a hit that lands on another of the party (friendly.ts), 1 = as on an enemy. The game's
 * own rule is none (why: design/2027-01-01-no-friendly-fire); the knobs are there to try some of it.
 * `damage`: health, burning, the wear on their wards and guards, and Arcane's disruption. `push`: every shove. `control`:
 * the build-up of chill and soak, the chance of a stun or knockdown, and how long a javelin pins. What you do to yourself,
 * heals, and ground anybody can stand in (fire, ice, puddles, rain) are no part of it.
 * why: code/2026-12-28-friendly-fire-in-three
 * `through` (1 = on): while those three are 0, your shots and beams go through a friend in their way. why: design/2027-01-01-shots-go-through-friends
 */
export const FRIENDLY = { damage: 0, push: 0, control: 0, through: 1 };

/**
 * What a bigger party meets at the stops of the roads and the land stories (trip.ts). `crowd`: enemies each friend brings, as
 * a share of those a stop has for one wizard; 0, or a share that comes to fewer, is a round of the stop's `more` list, two or three.
 * `health`: the share of their own health that the big ones and the leaders have on top for each friend.
 * why: design/2026-12-31-more-enemies-for-a-friend
 */
export const PARTY = { crowd: 0, health: 0 };

/**
 * The tide stone, a trial (tide.ts): while `on` is 1 every wizard carries one, and turns it on and off by its chip on the HUD.
 * Turned on, what they do to enemies deals `harm` of its damage, and their Water and Cold fill, chill and shove `more` times as
 * much. A turn takes `turns` s, so nobody stuns with it on and strikes with it off.
 * why: design/2026-12-31-the-tide-stone
 */
export const TIDE = { on: 0, harm: 0.5, more: 1.5, turns: 3 };

/** How long floor surfaces last, in seconds. */
export const SURFACE = {
  water: 20, ice: 16, fire: 12,
  /** frost damage a second that ice does to whoever stands on it (chill only) */
  iceChill: 8,
  /**
   * Water's states across casts: a fire floor boiling a puddle leaves a steam cloud of this radius for steamLife s (a bit
   * under a cast cloud's 8 s: the puddle was only a little water); cold through steam condenses it into a drizzle for
   * drizzleLife s (a short rain: a quarter less than a cast rain's 7 s, so the cloud you spent is worth less than one you cast).
   */
  steamRadius: 2, steamLife: 6, drizzleLife: 5,
  /** Fire on an ice wall leaves a puddle of this radius where it burns (a wall segment is about this wide). */
  meltPuddle: 0.9,
};

/** Water one can wade (wade.ts): the generated lands' rivers and lakes. */
export const WADE = {
  /** u from the shore at which it is at its deepest, and the share of your pace that takes. */
  deep: 3.5, slow: 0.52,
  /** u at the foot of a fall where the water churns, and the share of a wader's pace it leaves: how long climbing the fall takes. */
  foot: 1.5, churn: 0.3,
  /** s that ice from one rune of Cold lasts on it, more for each further rune, and u round a frozen body that freeze with it. */
  ice: 16, perRune: 0.4, block: 0.6,
  /** u/s that a river's plain current runs; the share of it that moves whoever stands where it is deepest. */
  current: 1.7, push: 0.5,
  /** Ice on running water (rafts.ts): u across a plate of it, s that a plain current needs to break one-rune ice at a plate whose way down is open, and the share of a plain current under which water counts as still. */
  plate: 2.1, gives: 1.7, still: 0.2,
  /** u from the map's edge within which it carries you out less and less, and at which not at all. */
  rim: 10, least: 5,
  /** What wading costs an enemy choosing its way, in u walked for each u waded on top of the walk itself: a bridge near by is worth going round for. */
  detour: 1.5,
};

export const STATUS = {
  // Durations lean toward Magicka's (it burns 5 s per stack, chills 10 s); a freeze outlasts its 4 s, so that there is time to use it.
  /**
   * Soak: how wet a body is, 0..1, filled by Water runes like chill by Cold. The pool holds
   * soakPool x sqrt(max HP); each Water rune in a hit adds soakPerRune times the hit's scale; it drains soakDecay of the
   * pool a second. Lightning's bonus, its chains' reach and a freeze's length scale with it; each Fire rune dries
   * dryPerRune of it. A puddle or rain soaks you through.
   */
  soakPool: 2.5, soakPerRune: 12, soakDecay: 0.04, dryPerRune: 12,
  /**
   * Burning is a pool of damage on the body. A hit adds burnShareFire x its Fire damage (nothing of the other elements'), and the
   * pool burns at the rate that spends it in `burn` seconds. A new hit can raise that rate, never lower it: what is too little
   * to burn hotter burns longer. It has no ceiling. At 1.75 one Fire ring still kills a goblin (30 HP). why: design/2026-12-23-burn-from-fire-alone
   */
  burn: 4, burnShareFire: 1.75,
  /**
   * Burn-only sources, per Fire rune in them. A fire floor lights you for burnFloorTouch on contact, then adds burnFloorRate
   * a second while you stand in it (a brush is forgivable, standing in fire isn't). A thorn's contact is flat.
   */
  burnFloorTouch: 6, burnFloorRate: 4, burnContact: 30,
  /**
   * Chill is how full a body's frost pool is, 0..1 (an enemy's up to chillMax). The pool holds chillPool x sqrt(max HP) frost damage, so big
   * bodies take more but never become unfreezable. It drains chillDecay of the whole pool a second, even under fire,
   * so a weak source plateaus or fails on a tough body. Full chill slows by chillSlow, and the first of it slows most
   * (hit.ts chillSlowOf). Fire takes thawPerRune off a rune, times the hit's scale, and burns with what is left of it. why: design/2026-12-23-chill-is-worth-the-damage
   * It fills by rune, not by damage (a frost-heavy spell is a slow-heavy spell): each Cold rune
   * in a hit adds chillPerRune frost, times the hit's scale (a channel's per-tick share, a shard's 0.75).
   */
  chillPool: 2.5, chillPerRune: 8, chillDecay: 0.1, chillSlow: 0.8, thawPerRune: 8,
  /** How full an enemy's pool gets, 1 being full: what is over that slows and freezes no more, it only takes longer to drain. Wizards and allies stop at 1. why: design/2027-01-01-extra-cold-lasts-longer */
  chillMax: 1,
  /** An Ice rune chills this share of a Cold rune: some chill comes with it, but its identity is damage. */
  iceChill: 0.6, // enough that one Ice on a wet goblin still freezes it (the special case of frost)
  /** Cold on a wet body freezes it from this much chill up: freezeShort s at that chill, up to `freeze` s when full, less up to freezeDry of it the drier it is. why: design/2026-12-24-a-one-rune-freeze-pays-off */
  freezeMin: 0.3, freezeShort: 4.5, freeze: 7.5, freezeDry: 0.25,
  /** The same for wizards and their allies, who can do nothing meanwhile. */
  freezeOwnShort: 1.5, freezeOwn: 4, freezeOwnDry: 0.5,
  /** The longest an enemy's cold holds a wizard, s. */
  freezeByFoe: 1.2,
  /**
   * Nobody is frozen for good: each second in the ice takes 1/freezeTires off the length of the next freeze, and each one
   * out of it gives freezeRests s back. What would hold for less than freezeLeast s doesn't freeze. A freeze that is broken early costs little.
   */
  freezeTires: 12, freezeRests: 1, freezeLeast: 0.5,
  /** The share of its chill a body still has when it thaws. */
  freezeKeeps: 0.5,
  /**
   * Shock is a chance, not a meter (electricity is instant). Each hit with Lightning stuns for
   * stunTime with chance x / (1 + x), x = shockRate x Lightning runes x the hit's scale x sqrt(shockRef / max HP). So one
   * Lightning stuns a goblin most times and a brute less than half; a channel's ticks add up to about shockRate
   * stuns a second per rune on a wizard-sized body, rather than a lock.
   */
  shockRate: 0.85, shockRef: 100, stunTime: 0.4,
  /**
   * Knockdown is a chance too: a hit with Earth floors for `knockdown` s with chance x / (1 + x), x = knockRate x its weight
   * x sqrt(knockRef / max HP). Its weight is Earth runes x the hit's scale x the share that got through stone armour (and past
   * a guard's resistance); under knockMin it never floors. Kept below the lightest whole Earth hit, a tapped ice-shard rock's
   * shard (rockTap x iceShardShare = 0.47).
   */
  knockRate: 1.44, knockRef: 100, knockMin: 0.45, knockdown: 0.6,
  /** The same for blows and the rest that hits by GEAR: their hits carry no form's number, so a light one counts for more. */
  gearKnockRate: 4, gearKnockMin: 0.25,
  /** Each Earth rune past the first keeps the body down this much longer, s. */
  knockPerRune: 0.1,
  /** Lightning on a wet target. */
  wetShockMult: 2,
  /** The hit that breaks a frozen target: Earth's, or an Ice spell's. */
  shatterMult: 2,
  /**
   * Steam (Water + Fire in one spell) never soaks. What it leaves is a scald: the burn's pool with no flames, so Water doesn't put
   * it out (Cold does). A steam spell deals its runes' damage in full and scalds for scaldShare of the burn its Fire would light;
   * steam from a weapon or a spell on yourself deals steamDamage and steamBurn of them.
   */
  scaldShare: 0.95, steamDamage: 0.8, steamBurn: 0.75,
  /**
   * What aims can't see in steam (veil.ts): an enemy that lost sight of its target walks to (and fires at) the spot it last saw
   * them, and gives up once within veilForget u of it, still blind. 0.9 u: inside a melee reach, so it has plainly checked the spot.
   */
  veilForget: 0.9,
};

export const SHAPES = {
  beamRange: 30, beamWidth: 0.35, // past the edge of the view: a beam runs until it hits something
  /**
   * A spray is a raindrop (geom.ts inDrop), narrow and long like Magicka's: it reaches sprayRange + sprayPerRune a rune
   * past the first, ending in a round bulb of sprayBulb (+ sprayBulbPerRune a rune) of that reach; its straight edges
   * run from the hands tangent to the bulb.
   */
  sprayRange: 6, sprayPerRune: 1, sprayBulb: 0.2, sprayBulbPerRune: 0.03,
  /**
   * Each form's number: one for every element, on everything in the spell, effects included. Held forms are per second (arcPower is
   * one zap, every arcInterval). Harder to land or closer to danger is worth more; a cast from safety, or one that aims itself, less.
   * why: design/2026-12-23-element-times-form
   */
  sprayPower: 1.25, beamPower: 1.8, arcPower: 0.35,
  /** A rock tapped, for half its runes, and fully charged; the charge runs between them. */
  rockTap: 1.4, rockFull: 3.2,
  /** Rings (the Discharge and the Earthquake too), bursts, the Lightning strike, and the delayed Arcane blast and Geyser. */
  ringPower: 2, burstPower: 1.6, strikePower: 1.6, blastPower: 1.8,
  /** A charged Arcane ring, tapped (for half its runes) and full; its burst is arcaneBurst of that. Full stays close to the uncharged ring and burst, and the burst under blastPower. why: design/2026-12-29-arcane-bursts-near-the-others */
  arcaneTap: 0.9, arcaneFull: 2.25, arcaneBurst: 0.75,
  /** Heals, judged by effective healing: the Life beam (hard to aim at allies, blockable); the Healing ring; the Healing palm (strictly close, so above the self-heal); each Chain heal zap (the easy, auto-aimed version, kept low). */
  lifeBeamPower: 1.5, healRingPower: 1.8, palmPower: 2.1, palmRange: 5.3, palmHalf: 0.08, chainHealPower: 0.25, healStrikePower: 2,
  arcRange: 6, arcJump: 3.5, arcInterval: 0.2, arcJumps: 2, // jumps, plus one per extra lightning rune (Chain)
  /** A Lightning jump counts a body as wet (and so preferred) from this much soak: a barely damp body at the edge of reach shouldn't beat a dry one beside you. why: code/2026-12-21-lightning-d */
  arcWetPick: 0.25,
  /**
   * Every missile flies at this speed (a quick rock at 60 % of it), unless one has a reason to differ. Ice shards keep
   * their short reach.
   */
  missileSpeed: 20, missileLife: 1.4, missileRadius: 0.3,
  /** How far an ice shard flies before it melts, u: the shotgun's reach. */
  shardRange: 7.2,
  /** Earth + Water + Cold's three ice shards fly this fast, u/s: faster than other missiles, for their shape. */
  iceShardSpeed: 32,
  /** Each ice shard's share of the rock: three of them hit as one. */
  iceShardShare: 0.334,
  /** Ticks between the ice shards leaving, and how far apart they fan, turns. */
  iceShardGap: 4, iceShardFan: 0.006,
  /** Earth's missiles (the rock and every rock carrying an element) fly this fast whatever the charge, u/s, this far, u. */
  rockSpeed: 25, rockRange: 28,
  /**
   * An Earth missile carrying an element, or fully charged, splashes where it ends (on a body or at the end of its flight), in three rings, each
   * radius times the charge factor (splashCharge0 + splashChargeK x the hit's scale over rockFull: 0.55 on a quick throw, 1 fully charged):
   * the impact, splashCore + splashCoreEarth at one Earth rune and grown() with more, splashPower of the whole hit (but only the body it struck can be floored) round where it
   * ended; then out to splashMid + splashMidRune a carried rune further, splashPower of what it carries; then
   * splashOuterRune a carried rune further, the status alone. A plain rock, fully charged, makes the impact alone. The outer two are centred splashAhead of their radius on along
   * the flight, so it washes on. The body it struck has had its hit.
   */
  splashCore: 1.25, splashCoreEarth: 0.25, splashMid: 0.6, splashMidRune: 0.35, splashOuterRune: 0.6, splashPower: 0.4,
  splashAhead: 0.3, splashCharge0: 0.2, splashChargeK: 0.8,
  /**
   * Caltrops (Ice Place): ice spikes on the ground for caltropLife s (+ lingerPerRune a rune), no hit
   * when they land. Whoever walks through is stabbed by the distance walked: caltropPerU of the payload a unit, so crossing
   * a 4 u field is about one Ice hit, and standing still is safe.
   */
  caltropLife: 10, caltropPerU: 0.25,
  /** Ice shards fly this much faster than other missiles (Ice: damage and quick flight). */
  iceFlight: 1.5,
  /**
   * The Shard stream (Ice Force, Ice's other beam; docs/explorations/2026-11-22-ice-rework.md): a channel that looses
   * streamRate shards a second along your aim at one Ice; every extra Ice fires faster instead of harder (the rate grows
   * on Ice's form curve, and each shard's share shrinks to match). Its damage a second is streamPower x a beam's for the
   * same payload (an Ice is two runes of regen, so it deals what a two-rune beam does).
   * Life + Ice is the same stream of healing shards: each heals healStreamPower / streamRate of a second of the payload,
   * whatever the Ice, so every extra Ice is more shards and more healing.
   * The aim starts loose (streamSpread turns either side) and settles to streamSettled over streamSettle s of holding.
   * streamRange u, a beam's reach, is the farthest you can aim. A shard goes through the first body and flies
   * icePast u on, to one more at icePierce of the hit.
   */
  icePierce: 0.6, icePast: 4,
  streamRate: 7, streamPower: 1.7, healStreamPower: 1.5, streamSpread: 0.03, streamSettled: 0.006, streamSettle: 0.6, streamRange: 30,
  /**
   * Where stream shards come down: each lands just past the aim point, scattered up to streamLandAlong u further along
   * the aim (never short, so what you aim at is hit) and streamLandAcross u across it, and ends there; a body in the way
   * is still hit first.
   */
  streamLandAlong: 0.8, streamLandAcross: 0.45,
  /**
   * The stream's arc: with streamArc 1 each shard leaves your side in its lane's direction, floats straight on at
   * streamArcStart of its speed, then turns at that speed on a circle of at least streamArcRadius u until it faces the
   * cursor where it left, then races up to full speed over streamArcBoost s.
   * The lanes take turns, a pair a tier: 2 at one Ice, 4 from streamLanes4At Ice, 6 from streamLanes6At, 8 from
   * streamLanes8At, 10 from streamLanes10At, the tiers spread in the order 1 4 2 5 3. Tiers 1, 2, 3 leave at a third,
   * two thirds and all of streamArcSpread turns off your aim (the outer pair behind you); tier 4 between 1 and 2 (a
   * half), tier 5 between 2 and 3 (five sixths). A lane at share f of the spread floats f x streamArcOut u and turns on
   * (0.7 + 0.9 f) x streamArcRadius (1, 1.3 and 1.6 times for tiers 1 to 3). Only where the cursor would sit inside that
   * circle (a very close aim) does the radius shrink, just enough to land.
   */
  streamArc: 1, streamArcSpread: 0.4, streamArcOut: 0, streamArcRadius: 1.5, streamArcStart: 0.5, streamArcBoost: 0.12,
  streamLanes4At: 2, streamLanes6At: 3, streamLanes8At: 4, streamLanes10At: 5,
  /**
   * Jitter, so the stream doesn't repeat on a visible beat: each shot leaves up to half of streamJitter of the gap between shots early or late
   * (at most 0.9), and each shard's lane direction is nudged up to streamArcJitter turns either way. Both from a hash
   * of the shot's number, so the same every run.
   */
  streamJitter: 0.6, streamArcJitter: 0.015,
  /** 1: each round of the lanes fires in its own shuffled order (effects.ts streamLaneOf), so the shards don't arrive in the same waves every round; 0: in order. */
  streamShuffle: 1,
  novaRadius: 4.2,
  patchRadius: 2, patchLife: 8,
  /** A trial: a player's harmful placed spells land this many times as wide. Not caltrops, steam, springs or heals, nor what an enemy or a fixture places. why: design/2027-01-02-stronger-placed-spells */
  placeWide: 1,
  /** What a player's Fire patch deals as it lands, × the spell. The other patches deal half, and an enemy's too. */
  patchHit: 0.5,
  /** How long a Healing spring lasts, s, whatever its runes: they make it stronger and wider. */
  springLife: 8,
  /** Each extra rune of steam or caltrops makes them last this share of their life longer. Fire and Cold get stronger and wider instead. why: design/2026-12-23-ground-spells-last-the-same */
  lingerPerRune: 0.2,
  /** Rain (Water Place): it keeps falling this long, plus rainPerRune per extra Water, soaking and dousing whoever is under it. */
  rainLife: 7, rainPerRune: 1,
  delayedBlast: 0.6, // geyser rumble / arcane blast fuse
  swingRange: 1.6, swingHalfAngle: 0.15,
  /** The imbued burst (Weapon cast with elements, no Sigil or Shield): a cone in front of you, longer than the ring round you and covering 40 % of its ground. Its reach grows with its runes (grown) up to imbueReachMax; aimed far, where it is narrow, it widens with them too. why: design/2026-12-30-aimed-bursts-reach-out */
  imbueRange: 4.5, imbueHalf: 0.17,
  /**
   * An Earth-led burst is a line, a tremor through the ground (narrow and long), whatever else is infused: whoever stands within lineHalf of it (u, plus their own radius) is hit. Always its full length, wherever you aim, and past reachMax.
   */
  imbueLineRange: 12, imbueLinePerRune: 0.9, imbueLineHalf: 1,
  /**
   * A Lightning-led burst forks: bolts from the staff to the nearest targets in the cone, each jumping on to one more.
   * Against the channelled arc it is all up front: more damage at once, a little less rune-efficient, no channel.
   */
  forkRange: 5.5, forkTargets: 3, forkJump: 0.6,
  /**
   * The ring is the burst aimed at yourself: a Weapon cast released with the
   * cursor within selfBurst (u) of you is the element's ring, and a Place within selfAim lands on you (Shield's ring, Sigil's orbitals
   * and motes). why: design/2026-12-29-a-wider-zone-for-the-ring
   * Further out the cone stretches: from stretchFrom to stretchTo (u of aim) its reach grows to farReach times
   * and its half-angle shrinks to farHalf times, smoothly, so one rune covers the same ground at any aim. Power per target stays.
   * No cone that harms reaches past reachMax, however many its runes. why: design/2026-12-30-aimed-bursts-reach-out
   */
  selfAim: 1, selfBurst: 2, imbueStretchFrom: 2.5, imbueStretchTo: 9, imbueFarReach: 1.8, imbueFarHalf: 0.3, imbueReachMax: 12,
  push: 6, // u/s added per water rune (Push)
  burstRadius: 1.4,
  /** A beam carrying Arcane bursts (burstRadius) round its target; carrying Lightning, it jumps on to the nearest other body within arcJump. Once every beamModEvery s, at beamModPower of a one-shot hit. */
  beamModEvery: 0.5, beamModPower: 0.54,
};

export const BODY = {
  wizardHp: 100, wizardRadius: 0.45, walkSpeed: 5.5,
  /**
   * × how fast everybody moves, wizards, enemies, allies and beasts alike: walks, runs, charges, leaps and grabs (which reach as far and take
   * longer), how fast a shield or a great bow turns after you, and what enemies shoot and throw, or a slower wizard couldn't get out of its way.
   * Not spells, Blinks, hops, knockback, wind-ups or any clock. Speeds elsewhere are as at 1: what compares one with how a body really
   * moves multiplies it by this. why: design/2027-01-02-one-pace-for-all-movement
   */
  pace: 1,
  /** Walking speed while you hold a channel or a charge, as a fraction of walkSpeed. */
  castWalk: 0.5,
  dummyHp: 400, dummyRadius: 0.5, dummyResetAfter: 3,
  friction: 0.25, // fraction of the gap to the wanted velocity closed per tick
  /**
   * Enemies edge apart until they no longer look inside each other (body-ticks.ts spread): the share of the overlap closed
   * a tick, the fastest it moves one (u/s), and the share of that for one planted in a blow. why: code/2026-12-23-elbow-room
   */
  spread: 0.4, spreadSpeed: 6, spreadPlanted: 0.05,
};

/**
 * How a pack of goblins comes at you (fan.ts): the angle each wants to its neighbours, seen from you (degrees; 0 turns the
 * fan off), how near they start to open out (u), the most their path bends (degrees) and how eagerly it does for each
 * degree still to go, over how many u of the last approach it straightens out, how far ahead they look for a clear way (u),
 * how near they turn their eyes on you (u), how much their paces differ (a share either way) and how far they weave (degrees).
 * `fit` go in at one body at once (0: all of them); the rest prowl from `ring` u off, or go for another no more than `detour` u
 * further away. One at its blows counts as `keep` u nearer, so it keeps its place.
 * With `pack` or more on one body, up to a third of them skulk in turn: each `lurk` s out of every `turns` it circles where the
 * others prowl, stands a moment, then goes in at `rush` times its walk (lurk 0: nobody).
 * Between two blows they edge round to their place when it is more than `settle` degrees off, at `edge` of their walk.
 */
export const FAN = { gap: 40, from: 14, turn: 65, eager: 1.3, straight: 2, look: 2.5, eyes: 2.5, uneven: 0.12, weave: 11, settle: 25, edge: 0.45, fit: 6, keep: 1.5, ring: 3.4, detour: 8, pack: 3, lurk: 4, turns: 10, rush: 1.3 };

/**
 * What makes running no way to win by itself, where a mode has it (mode.ts hunts; hunt.ts): the pace each kind runs at when you get
 * away, u/s (its own walk up close), from how far off it starts to run (u) and where it is at full pace. `cut` of them make for where you will be,
 * at most `ahead` s of your walk on, instead of for you. A blow follows you until it lands, at `lunge` of a pace that is
 * at least `step` u/s, big ones too; after it whoever is out of reach goes on after you at `after` of its pace. Who shoots
 * aims `lead` of the way ahead of a walker, along a straight line; `round` (0 to 1) is how far one with a bolt
 * or an arrow takes them to keep their distance from it instead, and so finds who runs circles. `hold`: how far a body you walk into stands its ground (0: the two of you give way alike, 1: you go round it).
 * `apart`: how far those who shoot stand from each other, u, and `abreast` the same while they come after you from further off.
 * `ring` (0 to 1): archers spread over that much of the whole way round you, round where you will be in `before` s, and run to their places.
 * `block`: how many of the small ones are the front rank, who get round a wizard and then close in together (roles.ts): round them `wide` u
 * off at `sprint` of their pace, until no opening is wider than `shut` turns. The others stay `back` u off, all round. They look `soon` s
 * ahead at most. 0: all of them go as in the modes without hunters.
 * `big`: how near those who charge down a marked line come to a walking wizard then, u, from places all round and apart from each other. 0, or who stands: they come straight at you.
 * `bend`: how far such a charge turns after you as it runs, degrees a second; they then keep coming while they wind up, and once they are past you they go on after you at once. 0: they stand to mark a line ahead of you and run it to its end.
 * Who shoots runs only to come nearer or to such a place, never to back off.
 * why: design/2026-12-26-running-is-not-winning, design/2026-12-27-enemies-that-stop-a-runner, design/2026-12-27-archers-stand-apart, design/2026-12-28-archers-run-abreast, design/2027-01-01-goblins-who-surround-you, design/2027-01-01-charges-that-turn-after-you
 */
export const HUNT = {
  run: { swarmer: 6.4, skeleton: 6, cultist: 6, shade: 6, imp: 5.8, bees: 5.6, grabber: 6.4, 'cult-bruiser': 4.4, brute: 3.4, 'dead-knight': 3.6, follower: 6.3, carrier: 4.2, caster: 5.2, crossbow: 5, roper: 6.8, doorwoman: 3.8, fencer: 7, captain: 3.6, shaman: 0, 'cult-priest': 0, necromancer: 0 },
  from: 2, full: 5, cut: 0.5, ahead: 1.2, lunge: 1, step: 5.8, after: 1, lead: 0.8, round: 0, ring: 0, before: 1.5, block: 0, soon: 4.5, shut: 0.35, wide: 5, back: 8, sprint: 1, big: 0, bend: 0, hold: 1, apart: 4, abreast: 5,
};

/** `trades` 1: each enemy who casts puts a pressure of his own on you (trades.ts). 0: shamans cast as in casters.ts, and priests and necromancers only loose bolts. */
export const CASTERS = { trades: 0 };

/** The goblins with a job (jobs.ts): what isn't one kind's own figure in archetypes.ts. */
export const JOBS = {
  /** The horn: nobody more comes while this many enemies are within `crowdIn` u of him; how far past the edge of a wizard's screen (SCREEN) help comes in, u, the first that has ground for it (under 0, in a place no bigger than a screen, it is seen coming); how far from him at the least; and how near him a wizard has to be for them to come. */
  crowd: 14, crowdIn: 40, comesPast: [3, 2, 1, -5, -8, -12] as readonly number[], comesFrom: 12, comesTo: 84,
  /** Swarms a beekeeper has out at once. */
  swarms: 2,
  /** Any guard an enemy carries, a shield or the wheel: the share of a hit from the front that still reaches him, and s he is on his back once it has stopped as much as it holds (archetypes.ts). */
  guardLeaks: 0.25, guardFloors: 1.8,
  /** The wheel: how far behind the bearer it covers another, u, and how far to either side of the line through him: so much at him, u, and so much more a u behind him. */
  coverBehind: 6.5, coverSide: 0.8, coverWidens: 0.4,
  /** Who he guards: those within `guardsIn` u. He stands `guardsAhead` u in front of their middle, but between the two `guardsOff` from the wizard; one nearer to him than `guardsFrom` u he goes for. */
  guardsIn: 16, guardsAhead: 2.8, guardsOff: [4.2, 7] as readonly [number, number], guardsFrom: 3.4,
  /** A pot: s in the air for any throw, u/s on top of that, how much of your walk it is aimed ahead; the share of its burst that burns on, and × a fire floor's life. */
  potAir: 0.45, potSpeed: 13, potAhead: 0.6, potBurns: 0.8, potFloor: 0.34,
  /** The damage of one Fire rune, which a pot's burst is measured in; the burst at the feet of one killed by fire, u and × a pot's. */
  potRune: 6, potsBurst: 2.1, potsHarm: 2,
  /** The drum: how far it carries, u; × the pace of those who hear it; and one tick in this many they get over a blow twice as fast. */
  drumReach: 9, drumPace: 1.3, drumRest: 2,
  /** The great crossbow: its bolt's speed, u/s, and flight, u; how near the line he has to be to shoot, turns; the share of the wind-up he still turns in. */
  greatSpeed: 26, greatFlies: 20, greatAimed: 0.02, greatTracks: 0.65,
  /** Its post: how far to either side of the barrow it turns, turns, how fast, turns/s, and how far before him it stands, u. The barrow comes round on its wheel, `greatWheel` u before him, until he is within `greatSet` turns of straight ahead. */
  greatCone: 35 / 360, greatSwings: 0.16, greatPost: 1.35, greatWheel: 2.1, greatSet: 0.015,
};

/**
 * A war drum (war-drum.ts): s of fight before somebody first runs to it, until the next one after he was stopped, and after it has
 * called; s he beats it until the call, has at most to get there, and may be off it before he has to start over. He comes from
 * within `from` u of it, if the wizard he is after is within `fight` u of it but not within `busy` u of him, and stands `gap` u off it.
 */
export const WAR_DRUM = { first: 2.5, again: 3, rests: 14, beats: 5, late: 6, off: 0.6, from: 14, fight: 20, busy: 2.2, gap: 0.12 };

/** The toll gate as three fights of different lengths (lengths.ts): a test room. why: design/2026-12-28-three-fight-lengths */
export const LENGTHS = {
  /** R there: runes per second, whatever RUNES.regen is tuned to. */
  regen: 0.5,
  /** The next group comes with this many left of those before, and one more for each friend. */
  few: 3,
  /** The share of a group's own health that each friend adds to it. */
  perFriend: 0.6,
  /** u at which those at the gate notice a wizard. */
  sees: 10,
  /** u to the side and up or down of every wizard beyond which a group comes: half the screen, and the group's own breadth. */
  unseen: [31, 19],
  /** s after a fight is won before the next stands ready, and with everybody down before it starts over; the share of health the fallen get up with. */
  rest: 6, again: 2.5, risen: 0.5,
};

/** Tiredness on the roads through the wilds (tired.ts), counted from 0, rested, to 1. why: design/2026-12-26-tiredness-on-the-road */
export const TIRED = {
  /** u of road, or runes cast in fights by each wizard, that alone would take a rested party all the way to 1. */
  travel: 1700, casts: 450,
  /** u round a wizard they can walk about in without getting anywhere: about a screen. */
  ring: 14,
  /** How far along you are tired, and the regen from there on. */
  from: 0.75, regen: 0.8,
  /** How far along you are exhausted, and the regen and walking speed from there on. */
  exhausted: 0.95, exhaustedRegen: 0.5, exhaustedWalk: 0.88,
  /** The share of it that a night takes away from whoever kept watch; the others sleep all of it off. */
  watch: 0.5,
};

/** Making camp (night-camp.ts), what is worth turning while playing: a party of up to `keeps` sleeps with its wards, buffs, turrets, glyphs and walls up; in a larger one a sleeper's end, and only whoever keeps watch has theirs. why: design/2026-12-29-one-attunement-and-sleep-lets-go */
export const CAMPING = { keeps: 2 };

/** What items do (worn.ts), ordinary and perfect. why: design/2026-12-29-items-from-stories */
export const WEAR = {
  /** Times the usual that Life (the stone) or Water (the finger) comes back at, with a perfect one. */
  regen: 1.25,
  /** How often each of the crown's jewels can be used up before it stays dark. */
  jewelUses: 2,
  /** What the boots take off a Blink (Concentration). */
  blink: 10, blinkPerfect: 15,
  /** The page: the share of health somebody healed back up stands with. */
  rise: 0.5, risePerfect: 0.75,
  /** The cushion: s without a step until Concentration comes back `conc` times as fast. */
  sits: 2, sitsPerfect: 1, conc: 2,
  /** The oil: times as long that what spells leave on the ground lasts. */
  lasts: 1.5, lastsPerfect: 2,
  /** A perfect mirror: what blows on wards cost, times the usual. */
  blows: 0.9,
  /** The share of lands whose story gives a perfect one: to somebody new to the item, and to who has an ordinary one. Coins for who gets nothing better and already carries every thing to use once. */
  chance: 0.1, again: 0.25, coins: 10,
  /** The smelling salts: the share of health somebody stands up with, and how far off (u) a fallen friend can lie. */
  salts: 0.5, saltsReach: 6,
  /** Bindings the stick of chalk gives until you next sleep. */
  chalk: 1,
};

/**
 * Going down where friends heal you back up (sink.ts). Healths are shares of max health: you fall to -start, sink to
 * -floor, and stand up once healed to zero. why: design/2026-12-22-healed-back-from-below-zero
 */
export const SINK = {
  /** How far below zero the first fall of a step takes you, and how much further each one after it. */
  start: 0.6, deeper: 0.2,
  /** Sunk a second, and how deep you are out until the fight gets you up: only a later fall reaches it while nobody sinks. why: design/2026-12-29-numbers-from-an-evening */
  rate: 0, floor: 1.2,
  /** s after a tick of healing that you don't sink (a Healing spring pulses each half second). */
  held: 0.6,
  /** The health you stand up with. */
  upHp: 0.2,
  /** Playing alone, once a step: s until you get up by yourself, with what health, and how far round and how hard (u/s) enemies are thrown back. */
  aloneAfter: 2.5, aloneHp: 0.3, shoveRange: 3, shove: 18,
  /** s without a button or any aim after which nobody is taken to be playing a seat. */
  awayAfter: 10,
};

/** The storm's waves that hit in the opening's harbor (storm.ts): s from one to the next, u they run in over the floor, and how tall the sea stands, × as drawn (nothing in the rules reads that one). */
export const STORM = { every: 6, reach: 6.5, high: 1 };

/** Survive's power-ups that carry numbers of their own, and Rally, which every wizard has there (survive.ts). */
export const PERKS = {
  /** Rally: seconds standing by a downed ally to bring them back. Casting, a weapon move, blocking or being held starts it over; a hit drains some. */
  rallyTime: 3,
  /** A hit on the rescuer drains this many seconds of the ring (at most once every rallyDrainGap s; burning counts), instead of emptying it. */
  rallyDrain: 1, rallyDrainGap: 0.5,
  /** Rally: how close you must stand, centre to centre (two wizards touching are 0.9 apart). */
  rallyRange: 1.6,
  /** Rally: the share of max health the ally comes back with (the breather gives half). */
  rallyHp: 0.4,
  /** Echo: seconds after a spell before its free echo goes off (from where you stand then, along your aim then); a channel's echo trails your aim by as much. */
  echoDelay: 0.4,
  /** Echo is this many times as likely to be on an altar before a key wave (survive.ts keyWave: the 5th and 8th of every eight). */
  echoKeyWeight: 3,
  /** Lingering: what you place or leave lingering lasts this many times as long, and is this many times as wide. */
  lingerLife: 1.5, lingerSize: 1.25,
  /** Quickstep, per stack: the share faster you walk, wind up and recover (a permanent, weaker Haste; the Haste aura is STRUCT.hasteMult). */
  quickstep: 0.15,
  /** Glass heart, per stack: the share more damage you deal, and the share of max health you lose (additive: two stacks are +50% / -50%). */
  glassDmg: 0.25, glassHp: 0.25,
  /** Wellspring, per stack: the share more total regen R (additive). */
  wellspring: 0.15,
};

/** The placeholder arena, in world units (a wizard is about 0.9 u wide). */
export const ARENA = { w: 24, h: 16 } as const;
/** Surface grid cell size. */
export const CELL = 0.5;

/**
 * A quiet stretch (quiet.ts), which a lost connection goes by: no living enemy within `near` u of any wizard (about three quarters of the screen's width), and
 * nobody hurt for `unhurt` s. A returning player less than `stays` u from where they were left isn't moved; one whose spot
 * is taken stands `beside` u from it, or twice that.
 */
export const QUIET = { near: 30, unhurt: 3, stays: 1.5, beside: 1.2 };

/** The most that any player's screen shows round their wizard, u to either side and up or down: the 16:9 view 30 u tall, whose far edge is wider, and the way it slides ahead of them (client view3d/camera3d.ts, walk-look.ts). Whoever comes into a fight does so past it. why: design/2026-12-29-nobody-pops-into-a-fight */
export const SCREEN = { halfW: 26, halfH: 20 } as const;

/**
 * Enemy nav (nav.ts): each wizard's distance field covers a window round them, windowW x windowH u (at most the room),
 * its corner snapped to windowSnap u steps. Enemies outside a wizard's window walk straight at them. Sized when a room
 * is made, so a change applies at the next room load. why: code/2026-12-10-nav-window
 */
export const NAV = { windowW: 64, windowH: 48, windowSnap: 4 };

/**
 * The encounter director (director.ts): a group is in a wizard's view while a member is within viewHalfW across and
 * viewHalfH up or down of them, about the play camera's ground at its usual distance (30 u tall, 16:9), a little inside.
 * A group sent to keep busy at a spot, or to flee to one: each member stops once within `near` u of it, so they spread round it.
 */
export const DIRECTOR = {
  viewHalfW: 24, viewHalfH: 13, near: 2,
  /**
   * A jab order: how far off its body a member waits (u, centre to centre: room to aim at either), the turns between
   * neighbours in the arc, s of one member's turn to go in, and the pace it hops back at (times its walk).
   */
  jabOff: 3, jabSpread: 0.11, jabEvery: 1.4, jabHop: 1.5,
} as const;

/** Shield and Sigil structures. */
export const STRUCT = {
  rockHp: 80, rockHpPerRune: 30, energyHp: 80, energyHpPerRune: 20,
  wallsPerOwner: 40, // a technical ceiling: rock times out (rockLife) and energy drains your pool, so play rarely meets it
  /** The quick Shield arc (Place, no drag) stands where the cursor is, centred on you: arcLen u long at any distance (so far
   * off it's nearly straight), never nearer than arcMin. A drag makes it a straight line, except one pressed within
   * arcZone of you and moved within arcRadial (the sine of its angle off straight toward or away from you: 0.2 is about 12°),
   * which sizes the arc (cast.ts tickSeat). arcMin and ringRadius are 3 u so a wall round you stands clear of you; ringSegs 16
   * keeps a segment about 1.2 u long, so the ring has no gaps. why: code/2026-12-21-self-ring-and-burst-reach */
  arcLen: 3.9, arcMin: 3, arcZone: 3, arcRadial: 0.2, arcSegs: 5, ringRadius: 3, ringSegs: 16, drawnSeg: 1.2,
  /** Rock walls stand this long (s), plus rockLifePerEarth per extra Earth, crumbling over the last rockCrumble s. */
  rockLife: 15, rockLifePerEarth: 3, rockCrumble: 3,
  /** Ice walls (Shield + Ice): a spike barrier, weaker and shorter-lived than rock, that stabs whoever presses against it
   * (touchPower of its payload each half second). Fire melts it: iceMelt times the damage. */
  iceHp: 50, iceHpPerRune: 20, iceLife: 10, iceLifePerRune: 2, iceMeltAway: 2, iceMelt: 2.5,
  /** Each stab breaks spikes off the piece that gave it: this much of its strength, so a piece at full strength stabs ten times. */
  iceStab: 5,
  /** A wall's elements on whoever touches it, each half second: an ice wall's spikes, a coat on rock. */
  touchPower: 0.2,
  wallThickness: 0.25,
  /** Enemies path through a barrier as if it were this many units of extra walking a cell (nav.ts), so a pack breaks through when going round is longer. */
  barrierDetour: 4,
  /** A coated force field bites the enemies pressing on it or battering it with its elements, each half second, at this scale (on the strong side: defensive spells are strong). */
  fieldBite: 0.3,
  waveSpeed: 7, waveRange: 6, waveHalf: 1.6, waveHalfPerRune: 0.4, shove: 8,
  /** Model A: energy structures drain Concentration; at the reserve floor the oldest breaks. (The old Shield-rune rates times CASTING.concPerRune.) */
  idleDrain: 0.75, wardDrainMult: 2, reserve: 12.5,
  /**
   * Wards (a ward is a battery that can wear out if overloaded). An
   * elemental ward stops wardSoftens of an element with its first rune of it, and n runes let through an n-th of what one does
   * (1 / 2 / 3 / 4 runes: a quarter, an eighth, a twelfth, a sixteenth), as resistance points added to the guards' and the imbue's
   * (walls.ts wardResist). It never decays. It has no HP of its own: a hit on it drains its caster's Concentration,
   * CASTING.wardSpecific for each point that gets through, on top of the idle drain, and at the reserve floor it
   * breaks. Stone armour (with Earth) is stuff, paid once: what it absorbs comes off its own armourHp.
   */
  wardHp: 60, wardPerRune: 0.67,
  /** Stone armour's strength over all its slabs with one Earth, and what each rune more adds. why: design/2026-12-28-walls-spread-thin */
  armourHp: 30, armourHpPerRune: 15,
  /** Life in a ward (or in stone armour): the share of the wearer's normal max health each Life rune adds while it stands. Casting it heals them wardLifeHeal a Life rune, so there is some extra at once; the rest starts empty. why: design/2026-12-23-life-ward-raises-max-health */
  wardLife: 0.5, wardLifeHeal: 10,
  /** A general ward (Shield alone) takes this share off every element's damage and every blow; a specific ward stops as much of its own elements with its first rune, and pays less for it. why: design/2026-12-23-playtest-numbers */
  wardSoftens: 0.75,
  /** Coat budget a coated force field starts each segment with (an arc's; spread over a ring's), whatever its runes, which make each bite stronger; a bite on an enemy spends coatBite of it, and at nothing left it is a plain barrier. why: design/2026-12-28-walls-spread-thin */
  coat: 18, coatBite: 3,
  /** A charged rock wall segment stores magic that hits it, chargePerArcane a rune of Arcane in it (about two bolts a rune), and bursts it chargeRadius u around when it breaks or is dismissed. why: code/2026-12-21-shield-rework */
  chargePerArcane: 40, chargeRadius: 2.2,
  /** A living hedge (Earth + Life) regrows hedgeRegen HP a second for every Life rune in it (a 120 HP wall mends in about 20 s) and takes hedgeBurn times the damage from Fire. why: code/2026-12-21-shield-rework */
  hedgeRegen: 3, hedgeBurn: 3,
  /**
   * Stone armour is slabs: its armourHp split into `slabs` equal slabs, circling slabRing (u) from the wearer's centre, where
   * enemies stop. Every blow that would harm the wearer (allies' too; not Arcane, not heals) meets the current slab: a blow up
   * to slabAllowance times what is left of it is stopped whole (no damage, no status, no push) and wears it; a bigger one
   * breaks it and the rest past the allowance reaches the wearer. A blow never wears more than one slab.
   */
  slabRing: 1.45, slabs: 3, slabAllowance: 1.25,
  turretInterval: 1.0, turretRange: 8,
  /** s between the shots of a turret that an enemy laid (Vidar, class.ts). */
  turretEnemy: 2.6,
  /** How far from a device's centre a burst still catches it. */
  deviceRadius: 0.5,
  /** A turret shot costs this share of its payload's runes, and fires uncharged, as your tap cast does. */
  turretShotCost: 0.5,
  /** Your turrets together spend at most this share of your total regen R from their main element: shots slow down to fit (and with more turrets). */
  turretShare: 0.13,
  glyphArm: 0.8, glyphRadius: 1.2,
  /** A glyph goes off glyphCharges times, whatever its runes; after each it re-arms in glyphRearm s. The snare glyph (Sigil alone) goes off once, and holds whoever steps on it for snareTime s. why: design/2026-12-23-glyphs-go-off-three-times */
  glyphCharges: 3, glyphRearm: 1.5, snareTime: 1.5,
  /** Each time a glyph goes off, it is its Place spell at this power, and what it leaves behind (fire, fog, rain, a spring) lasts glyphLasts of the cast's: all three together beat the cast by half, for the wait and the Binding. */
  glyphPower: 0.5, glyphLasts: 0.5,
  /** A trial: above 0, a player's glyph led by Arcane with another element in it goes off under anybody. One of Arcane alone still sleeps under who holds no magic. why: design/2027-01-02-stronger-placed-spells */
  glyphWake: 0,
  /** Orbitals: ring radius, turns a second, and how far from an orb (to the enemy's edge) it strikes: 3 u, so a foe is struck about 4 u from you, not when it walks into the orb. why: design/2026-12-23-playtest-numbers */
  orbitRadius: 1.3, orbitSpeed: 0.38, orbitStrike: 3,
  /** All the orbs one orbital cast makes strike this many times orbPower between them, as a glyph's three do (glyphCharges x glyphPower); your ring holds at most orbitMax orbs, and holds one Binding. */
  orbPower: 1.6, // an orb's form number, a burst's or a strike's: one hit close by
  orbitPower: 1.5, orbitMax: 4, // what one full cast (Sigil + 4) makes: feeding the ring refills it, it never banks more than a cast could
  auraTime: 15, auraRadius: 2.5,
  /**
   * What an aura that hurts (Fire, Ice, Steam) does each half second to everyone near it, as a form's number: Fire's all as burn.
   * Lightning's is shockAura, higher because it arcs to one body at a time. why: design/2026-12-23-orbs-and-auras-on-the-baseline
   */
  auraPower: 0.2,
  /**
   * Damaging auras (Fire, Spike, Lightning) reach friends too where FRIENDLY lets them, within this share of auraRadius (1.25 u: a partner at your shoulder
   * is caught, one two steps off is clear). Chilling, soaking, shoving and healing auras are unchanged. A first pass.
   * why: code/2026-12-21-spell-pass-d
   */
  auraFriendShare: 0.5,
  /** Regeneration (Sigil + Life on yourself): health each half second a Life rune. */
  regenAura: 5,
  /** Haste (Sigil alone on yourself or an ally): how many times as fast they walk, wind up and recover while it lasts (auraTime). */
  hasteMult: 2,
  /** The Lightning aura: each half second an arc to the enemy in auraRadius (the wettest, then the nearest), at this scale. */
  shockAura: 0.35,
  weaponUses: 30, motes: 3, moteRefund: 0.5,
  /** A Shield + elements Blink leaves the elements' Area spell where you stood, at this share of its power (the blink is the rest of its worth). */
  partingPower: 0.8,
  /** Reach of each conjured weapon, by its leading element. */
  reach: { earth: 1.6, arcane: 3.2, life: 1.2, lightning: 3.4, water: 2.2, fire: 1.8, cold: 2.8, blade: 1.8 } as Partial<Record<Element | 'blade', number>>,
};

/** The share of a knock's speed a body keeps each tick (ice aside). */
export const KNOCK_DECAY = 0.86;

/**
 * Weapons and guards (docs/explorations/2026-11-05-guards.md): the weapon-specific Heavies and
 * Specials, the Arcane wand, and the guards' Defend, Retreat and passives. Distances in world units.
 */
export const ARMS = {
  /** Your hands (hands.ts): a Heavy's power and reach against a Strike, a Sweep's power, the Retreat hop without a guard. */
  heavyScale: 1.8, heavyReach: 1.3, sweepScale: 0.8, retreatPush: 17,
  /**
   * The guardless hop (retreatPush, about 2 u): no blow, bolt or shove lands for hopSafe s, and walking is ignored while
   * it lasts. A hop protects again only hopGap s after the last safe window ended; inside that gap it only moves you.
   * why: design/2026-12-21-safe-hop
   */
  hopSafe: 0.3, hopGap: 0.6,
  /** The plain blade's Heavy, in place of heavyScale: a full draw is three and a half Strikes. */
  bladeHeavy: 3.5,
  /** The plain blade's Sweep reaches this much further than its Strike, so it takes both of a pair 3 u apart. */
  bladeSweepReach: 1.15,
  /**
   * Every blow (Strike, Sweep, the staff's shove) is a physical hit as well as the weapon's elements,
   * so an element that deals no damage (Water) still lands. Per weapon (staff = none held): the
   * physical damage, the knockback (u/s), the Strike's cone half-angle (turns) and its reach as a
   * multiple of the weapon's (STRUCT.reach). The hands heal, so they deal no physical hit.
   */
  blowDmg: { staff: 4, water: 5, life: 0, cold: 4, lightning: 3, fire: 2, earth: 2, blade: 6 }, // the maul's Earth is already the weight: 2 on top of its 11
  /** The share of a Strike's or Sweep's recovery that's committed: after it, a spell or a Retreat may cut the rest short (responsiveness over a full follow-through); another Strike still waits. */
  strikeCommit: 0.4,
  /**
   * Strike rhythm (s): the recovery after a Strike or a Sweep with each weapon, drawn as the weapon's
   * follow-through (pillar 4: a visible rhythm, not a hidden cooldown). It keeps a spammed Strike near
   * half the DPS of the same element's committed spell (docs/explorations/2026-11-05-weapon-dps.md):
   * a weapon is the cheap, always-ready option, not the strongest. Light weapons recover fast, the maul slowly.
   */
  strikeRecovery: { staff: 0.6, water: 0.65, life: 0.35, cold: 0.9, lightning: 0.9, fire: 0.8, earth: 1.4, arcane: 0.62, ice: 0.45, blade: 0.65 }, // the bow nocks fastest
  /**
   * Timed blows: the Strike winds up from the press and lands on its contact tick, strikeStartup s after the press (or
   * strikeSnap s after the release, if that is later: the swing from the cocked pose to contact). The Heavy lands
   * heavySnap s after its release, from the charge pose. Startup is taken out of the recovery, so the weapon's rhythm
   * (strikeRecovery) stays. A weapon not listed strikes on the release. why: design/2026-12-15-weapon-blow-timeline
   */
  strikeStartup: { fire: 0.14, earth: 0.38, lightning: 0.25, cold: 0.08, water: 0.1, arcane: 0.08, ice: 0.05, life: 0.06 } as Partial<Record<string, number>>,
  strikeSnap: { fire: 0.06, earth: 0.1, lightning: 0.06, cold: 0.05, water: 0.05, arcane: 0.04, ice: 0.03, life: 0.04 } as Partial<Record<string, number>>,
  heavySnap: { fire: 0.08, earth: 0.12, lightning: 0.08, cold: 0.06, water: 0.07, arcane: 0.05, ice: 0.03 } as Partial<Record<string, number>>,
  /**
   * The bow's Strike starts from the drawn pose (strikeStartup.ice) while it is drawn (bowDrawn: a shot within bowLinger s,
   * or the aim on an enemy within bowAimReach of its arrows' range and bowAimSide u of the line); otherwise it is raised
   * first, bowRaise s from the press, so no arrow leaves before the string is drawn.
   */
  bowRaise: 0.15, bowLinger: 1, bowAimReach: 0.8, bowAimSide: 1.2,
  /**
   * A timed weapon's Sweep winds up as its Strike does (from the Shift+LMB press), then its blade turns once round you
   * over sweepSpin s, hitting each body as it passes that body's bearing. The startup and the spin are taken out of
   * the recovery. why: design/2026-12-15-weapon-blow-timeline
   */
  sweepSpin: { fire: 0.28, earth: 0.36, lightning: 0.3, water: 0.3 } as Partial<Record<string, number>>,
  /**
   * A Sweep's speed as its spin starts (turns per spin): 0 starts it from rest; the whip's is flung on from its
   * wind-up's turn, so the wind-up and the spin are one motion. why: design/2026-12-15-weapon-blow-timeline
   */
  sweepFling: { lightning: 1 } as Partial<Record<string, number>>,
  /** A timed weapon's Heavy charges in stages: the pose at the tap window's end, a second stage held this long (s from the press), full at the tap window plus RHYTHM.chargeMax. Its power snaps to the stage. */
  chargeStage2: 0.65,
  blowKnock: { staff: 3, water: 12, life: 0, cold: 4, lightning: 3, fire: 4, earth: 9, blade: 4 },
  blowHalf: { staff: 0.15, water: 0.11, life: 0.12, cold: 0.07, lightning: 0.1, fire: 0.15, earth: 0.15, blade: 0.065 },
  /**
   * The swung blades: how far to each side of the aim the drawn blade passes (turns), wider than blowHalf. A Strike or Heavy
   * with no enemy in its cone still takes the one nearest the aim that the blade passes over; swingSlack (u) is
   * added to its reach for that, since a body is drawn a little wider than it is in the sim. why: design/2026-12-22-a-swing-hits-what-it-passes
   */
  swingHalf: { fire: 0.195, blade: 0.195 } as Partial<Record<string, number>>,
  swingSlack: 0.2,
  blowReach: { staff: 1, water: 1.2, life: 1.5, cold: 1, lightning: 1, fire: 1, earth: 1, blade: 1 },
  /** A blow's elements land at this share of a spell's power (a Sweep at sweepScale of that again). */
  blowPayload: 0.5,
  /**
   * How a weapon's damage grows with its runes, in every hit it makes. Its deepest element counts in full and each
   * further rune of it adds deepRune of a rune's damage; every other element adds wideShare of its own. Statuses count
   * every rune (a burn grows with the damage). why: design/2026-12-22-deep-weapons-beat-wide
   */
  deepRune: 1.5, wideShare: 0.2,
  // ---- Heavies (2 uses unless noted) ----
  /** Weapon waves (trident slash, fire wave, earth fissure): their power, half-width and how far they roll. */
  waveScale: 0.8,
  tideHalf: 1.0, tideRange: 5,
  fireHalf: 1.5, fireRange: 6,
  quakeHalf: 0.45, quakeRange: 7.5,
  /** Healing link (Life): picks the ally within linkPick of the cursor, holds to linkRange (or a wall), heals linkHeal hp/s, costs linkUses uses a second. */
  linkRange: 8, linkPick: 1.5, linkHeal: 12, linkUses: 1,
  /** Charged bolt (Arcane wand): its power at full charge, and how fast it flies. */
  chargedBolt: 0.75, boltSpeed: 14,
  /** Impaling dash (Cold): this many times the spear's reach; frozen targets on the way shatter. */
  dashMult: 2.5,
  /** Chain lash (Lightning): jumps after the first target, and how far each jump reaches. */
  lashJumps: 3, lashJump: 3.5,
  // ---- Specials ----
  /** The spear's javelin: uses, speed, how long it pins (roots) the target, and the frost it leaves. */
  javelinUses: 2, javelinSpeed: 16, pin: 1.5, frostRadius: 1.0,
  /** Arcane wand: the Strike bolt's power; Siphon (held Special, SIPHON) with nothing to strip roots you and multiplies your rune regen by siphonMult, for siphonUses a second. */
  boltScale: 0.3, siphonMult: 1.5, siphonUses: 1, // siphonMult: half of what the old Attune gave (x2), so +50 % while rooted with nothing to strip
  /** Ice bow: the Strike icicle's power, speed (u/s, the wand's bolt flies 14) and life (s); the Heavy's lance, one big
   * icicle that pierces everyone in its line,
   * lanceScale at a full draw (0.6 of it untouched), lanceRadius u wide at a full draw, flying lanceLife s. */
  arrowScale: 0.45, arrowSpeed: 22, arrowLife: 0.8, lanceScale: 1.5, lanceRadius: 0.35, lanceLife: 1.1,
  /**
   * Ice bow's Special, Hail: an arrow lobbed at the cursor (at any distance) marks a hailRadius u circle there
   * for hailFuse s (the telegraph), then icicles rain on it for hailFall s in hailPulses pulses, hitting everyone
   * inside (friends too), hailScale of a spell's payload in all. why: design/2026-12-15-ice-bow-hail
   */
  hailScale: 0.45, hailRadius: 1.6, hailFuse: 0.5, hailFall: 0.4, hailPulses: 4,
  /** Mend (Healing hands' held Special): heals allies within auraRange (not you) auraHeal hp/s, auraUses a second; you walk at auraWalk. */
  auraRange: 3.5, auraHeal: 7, auraUses: 1, auraWalk: 0.5,
  /** Carrying a guard, or a weapon, costs this much walking speed each. */
  carryWalk: 0.95,
  // ---- Guards ----
  /** Retreat and Defend share this fixed recovery after a Retreat (pillar 4: a rhythm, not a hidden cooldown). */
  retreatRecovery: 0.5,
  /** Parry windows (s): the Mirror buckler's is the widest. */
  parryMirror: 0.2, parry: 0.12,
  /** Frontal block arcs (half, turns). */
  blockMirror: 0.09, blockBulwark: 0.2, block: 0.13,
  /** Walking while blocking (x walk speed): the Mirror is Light (1); the Bulwark slows you most; and the Bulwark's always-on slow. */
  blockWalk: 0.7, bulwarkBlockWalk: 0.4, bulwarkWalk: 0.85,
  /** Retreat distances: Backstep, Shove step, Flame step, Ice slide, Blink, Surge, Phase, Seed step. */
  backstep: 3, shoveStep: 1.5, flameStep: 3, iceSlide: 5, blink: 3, surge: 3, phase: 2.5, seedStep: 2.5,
  /** Shove step (Bulwark): the slab's reach, its knockback and the stun it leaves. */
  shoveRange: 2.6, shoveKnock: 14, shoveStun: 0.6,
  /** Phase (through bodies), the Flame step's fire line, the Blink spark, and the Seed step's healing bloom, in seconds; the bloom's radius. */
  phaseTime: 0.5, flameLine: 1, spark: 4, seedHeal: 15,
  /** Heals: Leaf regrowth (hp/s), a Leaf block to allies around you (hp/s), a Leaf parry (you too), and how far "around" reaches. */
  regrowth: 1, leafBlockHeal: 8, leafParryHeal: 20, leafRange: 3.5,
  /** A Rime block chills a melee attacker by this much (chill stacks). */
  rimeChill: 8,
  /** Guard damage multipliers: the Spark ring is the weakest block; Water douses the Ember targe. */
  sparkBlock: 1.5, emberWater: 2,
  /** A Water shot blocked by the Ember targe counts as at least this much damage (before emberWater). */
  emberDouseMin: 10,
  /** A Tide shield's block shoves a melee attacker back this hard. */
  tideShove: 8,
  /**
   * The Spike kite (Ice; explorations/2026-11-17-guard-refinement.md), the defensive one of the two that hurt: its block
   * stops melee like the Bulwark's and stabs the attacker (spikeStab, a share of an Ice rune); Bristling stabs any melee
   * attacker that lands a blow on you, from any side (spikeTouch). Its parry bursts spikes in a cone and leaves caltrops
   * in front; its Retreat (Spike step) leaves caltrops where you stood: radius spikeCaltropR, lasting spikeCaltropLife s.
   */
  spikeStab: 0.6, spikeTouch: 0.3, spikeBurstRange: 2.5, spikeBurstHalf: 0.18, spikeBurstScale: 1,
  spikeStep: 2, spikeCaltropR: 0.9, spikeCaltropLife: 4,
  // ---- Parry effects ----
  /** Bulwark: bashes down an attacker within bashRange, knocking it back at bashKnock. */
  bashRange: 3, bashKnock: 9,
  /** Ember: a burst of flame in a cone this long and this wide (half, turns). */
  flameBurstRange: 2.5, flameBurstHalf: 0.16,
  /** Rime: freezes a melee attacker this long (s), and a wizard who attacks this long. */
  rimeFreeze: 3, rimeFreezeOwn: 1.5,
  /** Spark: a discharge that jumps to this many enemies within dischargeRange, at this power each. */
  dischargeJumps: 3, dischargeRange: 4, dischargePower: 0.8,
  /** Tide: a wave in a cone this long and wide (half, turns) that shoves at tideWaveKnock. */
  tideWaveRange: 3.2, tideWaveHalf: 0.2, tideWaveKnock: 10,
  // ---- Retreat effects ----
  /** Surge (Tide): the wave left in front, its cone (half, turns) and its shove. */
  surgeReach: 3, surgeHalf: 0.18, surgeKnock: 9,
  /** Ice slide (Rime): push per unit of slide (ice barely slows you, so it needs far less than plain floor). */
  iceSlidePush: 1.8,
  /** Blink (Spark): the radius of the spark it leaves where you stood. */
  sparkRadius: 0.75,
  /** Mixing (explorations/2026-11-05-guards-round-2.md): a mixed-in element brings this share of its resistance row per rune (2 runes: all of it), and its coat bites at this power. */
  mixShare: 0.5, coatScale: 0.5,
  /** Each rune in a guard past the first adds this much guard HP and Retreat distance. */
  runeSize: 0.15,
  /** A guard resistance this high (an own-element guard's) also wards off that element's status: no stun, burn or chill. */
  resStatus: 3,
  /**
   * Prism (Arcane): a raised Prism blocks prismBlock of the Arcane in what hits it, damage and so its disruption (the anti-magic guard,
   * nothing special against blows; why: code/2026-12-21-arcane-gear). What its raised block takes is stored as charge (up to chargeMax; it fades chargeFade
   * a second once lowered). Lowering the block with at least lanceMin stored fires the Lance: an arcane
   * line lanceRange long that deals lanceBase + the charge to everything on it, carrying the coat.
   */
  prismBlock: 0.8, chargeMax: 60, chargeFade: 6, lanceMin: 10, lanceBase: 8, lanceRange: 7, lanceWidth: 0.45,
  /** Weapon Specials scale with every rune too: each weapon rune past the first adds this much Mend healing; */
  specialRune: 0.25,
  /**
   * The imbue: each non-Life rune in a heal adds blessRate resistance (times the hit's scale: a second of a heal channel
   * adds it once) to its guard's strengths, and it decays blessDecay of itself a second (it lingers).
   */
  blessRate: 0.75, blessDecay: 0.1,
  /** ...and fades by this much flat a second as well, so it ends (about 20 s after a strong heal) without a floor. */
  blessFade: 0.02,
  /** What each guard takes before it breaks. */
  hp: { mirror: 90, bulwark: 160, ember: 90, rime: 90, spark: 45, tide: 90, prism: 90, leaf: 90, spike: 120 },
};

/**
 * The share of the damage each guard stops just by being carried, raised or not, from every side (0.25 = a quarter less; negative =
 * a weakness, that much more). Mixed-in elements and wards add to it as resistance points (guards.ts rowAt). An
 * unmixed guard cuts blows and shots by a tenth at most this way: stopping them takes raising it. why: design/2026-12-28-the-bulwark-protects-when-raised
 */
export const GUARD_STOPS = {
  bulwark: { physical: 0.1 },
  mirror: { physical: 0.1 },
  ember: { fire: 0.75, cold: 0.5 },
  rime: { physical: 0.1, fire: -0.25, cold: 0.75 },
  spark: { physical: -0.25, lightning: 0.75 },
  tide: { fire: 0.5, cold: -0.25, lightning: -0.5 },
  prism: { arcane: 0.5 },
  leaf: { fire: -0.25, arcane: 0.5 },
  spike: { physical: 0.1, fire: -0.25, cold: 0.5 },
};

/**
 * How far a spell of n runes reaches, from its reach at one: the ground it covers grows with the runes (two cover twice
 * as much, five five times), so the reach grows with their square root.
 */
export const grown = (one: number, n: number): number => one * Math.sqrt(Math.max(1, n));

/**
 * A spray's raindrop at n runes (SHAPES; geom.ts inDrop): its reach, its bulb's radius, and the tangent of its edges'
 * half-angle (the views take atan of it). `base` is the reach at one rune and `perRune` what the bulb gains a rune (a possessed fixture's own).
 */
export function sprayShape(n: number, base: number = SHAPES.sprayRange, perRune: number = SHAPES.sprayBulbPerRune): { range: number; rb: number; tanHalf: number } {
  const k = Math.max(1, n) - 1, range = base + SHAPES.sprayPerRune * k, rb = range * (SHAPES.sprayBulb + perRune * k), c = range - rb;
  return { range, rb, tanHalf: rb / Math.sqrt(Math.max(1e-6, c * c - rb * rb)) };
}

/**
 * A trial of fighting up close, off while `arms`, `swing`, `back` and `mend` are 0. `arms`: the Flame sword and the maul take the runes of their own element through the blade
 * (hands.ts armBlow), cost no Binding and no walking speed, and last. `floors`: s that whoever was about to strike lies on the ground when Earth through
 * the maul breaks it off. `swing`: a raised guard stays up while you strike, and every guard stops
 * the blows from its front. `back`: s until a beaten guard is whole by half again, instead of being lost. `mend`: what a raised
 * or carried guard gets back for each enemy a blow of yours lands on. `any`: with `arms`, 1 = any runes but Life, Shield and Sigil go through these
 * weapons, in place of the aimed cast they would be; 2 = and the lead element shapes the tapped blow (hands.ts SHAPED).
 * `infuse`: with `arms`, such a weapon keeps every rune it was made with, and a blow that lands spends this share of each and carries it; an element
 * you can't pay for stays out of that blow, and steel alone costs nothing (hands.ts infused). Queued runes are then cast from the hand as ever.
 * `step`: with `arms`, a blow at an enemy out of reach by no more than this (u) carries you up to it first; with nobody there you stay where you
 * are. `leapBack`: a Bulwark's Retreat hops back this far (u; 0 = its own short step); it is ready again after `leapRest` s, or at once when a
 * blow of yours lands. `feel`: drawn and heard only, 1 = heavier hits.
 * `chain`: 1 = Strikes one after another are a cut, a cut back and a heavier finisher (CHAIN).
 * `pays`: the Bulwark is a shield of your own Concentration, this much of it for each point it holds off (0 = off; below are its other numbers, SHIELD).
 * `gear`: with `arms`, each fight to rate begins with a sword of Fire and Lightning in hand (1), and a Bulwark too (2), as if found before it (guards.ts takeGear).
 * 3 = two weapons and an off hand of your choice, all five weapons and each with its own trick, a Prism you hold up as the Bulwark, and no guards to conjure (gear.ts, gear-blows.ts; numbers in LOADOUT).
 * why: design/2027-01-02-weapons-you-carry, design/2027-01-01-runes-through-the-weapon, design/2027-01-02-a-shield-for-who-stays, design/2027-01-01-step-in-and-heavier-hits, design/2027-01-01-a-chain-of-three-swings
 */
export const FRONT = { any: 0, arms: 0, floors: 1.5, swing: 0, back: 0, mend: 0, infuse: 0, step: 0, leapBack: 0, leapRest: 12, feel: 0, chain: 0, pays: 0, gear: 0 };
/**
 * The Bulwark with FRONT.pays on: nothing while carried, and raised it stops `blows` of a blow and `shots` of a shot that come within `half` (turns to
 * either side) of where you face, and you walk at `walk` of your speed. Your Concentration doesn't come back meanwhile, but each swing that lands
 * gives `gives` of it. It falls when `falls` is all you have left (where a ward breaks too) and can be raised again once you have `rises`. Behind it
 * you have your hands and no spells: queued runes wait.
 */
export const SHIELD = { blows: 1, shots: 1, half: 0.33, walk: 0.8, gives: 8, falls: 12.5, rises: 30 };
/**
 * The three Strikes of such a chain (FRONT.chain: a cut, the cut back, a finisher), as shares of the weapon's own: how long each winds up and how long
 * it is until the next, and how hard it hits, which is also how much of its runes it spends. It goes on for a Strike begun within `gap` s of being free to.
 */
export const CHAIN = { startup: [1, 1, 1.9], rest: [0.9, 0.9, 1.35], scale: [1, 1, 1.6], knock: [1, 1, 1.8], gap: 0.6 } as const;
/**
 * What you carry by choice (FRONT.gear 3). `swap`: s before you can do anything with the other weapon.
 * `power`: what a weapon's runes land at, as a share of the sword's. `burst`, `burstR`: the burst a chain's third swing ends in, as a share of that
 * swing's runes, and how wide (u).
 * Sword: `blinkHit` s after a Blink next to an enemy the next swing is the third one, and if it lands gives `blinkGives` of the Blink's Concentration back.
 * Maul: its third throws down everyone within `slamR` u for `slamDown` s, a big one (or whose wind-up it breaks) at most every `slamAgain` s.
 * Spear: its third pushes at `spearPush` u/s; its Sweep turns in `spearSpin` s (without the trial it throws a javelin). Whip: its third jumps on to `whipJumps` more within ARMS.lashJump.
 * Bow: an arrow flies at `shotSpeed` u/s over everybody, `shotFar` u at most, and lands on the enemy within `shotPick` u of the cursor. Shots in a row at
 * the same one without a step, each within `shotGap` s of the last, land at `shots` of the runes' harm and `shotSteel` of its own; the last goes on.
 * Hourglass: `glassGives` times the regen for `glassCosts` Concentration a second, from `glassNeeds` on, only in a fight.
 */
export const LOADOUT = {
  swap: 0.25, burst: 0.4, burstR: 1.5, blinkHit: 1.5, blinkGives: 0.7, slamR: 2.6, slamDown: 1.2, slamAgain: 4, spearPush: 15, spearSpin: 0.3, whipJumps: 3,
  shotSpeed: 20, shotFar: 15, shotPick: 1.8, shotGap: 2.5, glassGives: 2, glassCosts: 12, glassNeeds: 10,
  power: { fire: 1, earth: 1, cold: 0.85, lightning: 0.6, ice: 1 } as Partial<Record<string, number>>,
  shots: [0.7, 1.1, 1.8], shotSteel: [3, 5, 8],
};

/**
 * Every tunable gameplay number, as one flat list the debug panel and the balance harness use.
 * Entries point into the config tables (config.ts, the archetype table, the wave timings), so
 * setting one changes the game on the next tick, and `overrides()` lists what differs from the
 * defaults as a JSON-able map you can paste back into config.ts.
 *
 * Determinism: the tables are part of the rules. Two peers (or a replay) agree only if they run
 * the same overrides, so `tuningHash()` names a tuning; a replay or a lockstep session should
 * carry it. Tuning live is a local, dev-only thing until then.
 */
import { ARCHETYPES } from './archetypes';
import { ARMS, BODY, COMBAT, DAMAGE, NAV, PERKS, RHYTHM, RUNES, SHAPES, STATUS, STRUCT, SURFACE } from './config';
import { WAVE_TIMES } from './waves';

export interface Tunable {
  id: string;
  group: string;
  label: string;
  def: number;
  min: number;
  max: number;
  step: number;
  help?: string;
  get(): number;
  set(v: number): void;
}

/** One-line explanations for the numbers that matter most to feel. */
export const TUNING_HELP: Readonly<Record<string, string>> = {
  'nav.windowW': "Enemy nav: how wide (u) each wizard's path window is; enemies outside it walk straight at the wizard. Applies at the next room load.",
  'nav.windowH': "Enemy nav: how deep (u) each wizard's path window is. Applies at the next room load.",
  'nav.windowSnap': "Enemy nav: the steps (u) a path window's corner moves in as its wizard walks (at most a quarter of its side). Applies at the next room load.",
  'structures.turretShotCost': 'A turret shot costs this share of its runes (0.5 = half). Shots fire uncharged, like your tap cast.',
  'structures.turretShare': 'All your turrets together spend at most this share of your total regen R from their main element; shots slow down to fit (and slow further with more turrets).',
  'body.castWalk': 'How fast you walk while holding a channel or charge, as a fraction of walk speed (1 = no slow-down, 0 = rooted). Hold LMB and RMB together to walk and cast.',
  'arms.hopSafe': 'The guardless hop (Shift+RMB): seconds no blow, bolt or shove can hit you, walking ignored.',
  'arms.hopGap': 'Seconds after the safe window of a hop before another hop protects; inside them a hop only moves you.',
  'arms.bladeSweepReach': 'How far the Sweep of the plain blade reaches, in Strike reaches.',
  'arms.bladeHeavy': 'The Heavy of the plain blade, in Strikes, at a full draw (0.6 of it untouched).',
  'runes.regen': 'R: runes per second in total, shared equally among the pools that are not full (an empty one takes emptyShare shares). The main pace knob: lower means fewer, more deliberate casts.',
  'runes.emptyShare': 'How many shares of R a pool under a whole rune takes; every other pool that is not full takes one.',
  'runes.surviveStart': 'Survive: runes per element at the start of a run (Sigil: surviveSigil).',
  'perks.wellspring': 'Wellspring: the share more total regen R per stack.',
  'runes.max.fire': 'How many Fire runes fit in your pool (also caps how many you can put in one spell).',
  'rhythm.windup': 'Seconds before any spell goes off. Plus windupPerRune for each rune in it.',
  'rhythm.windupPerRune': 'Extra wind-up per rune: what makes big spells feel heavy.',
  'rhythm.recovery': 'Seconds after a cast before the next can start.',
  'rhythm.naturalChannel': 'Beams and sprays are free for this long, then cost upkeep.',
  'rhythm.upkeep': 'Runes per second a channel costs past its natural duration, for each rune in it, from the pool of that rune (Ice: Water and Cold).',
  'combat.channelRate': 'Beam / spray damage per second = per-hit damage x this.',
  'combat.healPerLife': 'Healing per Life rune for one hit (channels: per second x channelRate).',
  'status.soakPerRune': 'Soak each Water rune in a hit adds, against a pool of soakPool x sqrt(max HP).',
  'status.soakDecay': 'Share of the soak pool that drains each second.',
  'status.dryPerRune': 'Soak each Fire rune in a hit dries off.',
  'status.steamDamage': 'Share of their damage that Water + Fire hits deal: steam stays below Fire.',
  'status.steamBurn': 'Share of the burn that steam lights.',
  'status.freeze': 'Seconds frozen at full chill. Less chill freezes for less, down to freezeShort.',
  'status.freezeShort': 'Seconds frozen at the lowest chill that freezes (freezeMin).',
  'status.freezeMin': 'How full the frost pool must be (0 to 1) before Cold can freeze a wet body.',
  'status.iceChill': 'An Ice rune chills this share of a Cold rune: some chill comes with it, but its identity is damage.',
  'status.chillPool': 'Frost pool size = this x the square root of max HP. Larger: everything is harder to chill.',
  'status.chillPerRune': 'Frost each Cold rune in a hit adds to the frost pool, times the scale of the hit.',
  'status.shockRate': 'How likely a Lightning hit is to stun: x = rate x Lightning runes x hit scale x sqrt(shockRef / max HP); chance x / (1 + x).',
  'status.shockRef': 'The max HP at which shockRate applies as is: bigger bodies are shocked less often.',
  'status.stunTime': 'How long a shock stuns, s.',
  'status.knockRate': 'How likely an Earth hit is to knock down: x = rate x weight x sqrt(knockRef / max HP); chance x / (1 + x). Weight = Earth runes x hit scale x share through stone armour and a guard.',
  'status.knockRef': 'The max HP at which knockRate applies as is: bigger bodies are floored less often.',
  'status.knockMin': 'The lightest Earth hit that can knock down, in runes: a leak through stone armour under this never does.',
  'status.knockdown': 'How long a knockdown lasts, s.',
  'status.burnAura': 'Burn a fire aura adds each half second, per Fire rune in it.',
  'status.chillDecay': 'Share of the whole frost pool that drains each second, even under fire. Higher: tough enemies need a stronger Cold source.',
  'status.chillSlow': 'How much slower a body is at full chill, moving and attacking (0.6 = 60 % slower).',
  'status.burn': 'Seconds the burn pool is spent over, refreshed by each new fire hit.',
  'status.burnBase': 'Burn added when a fire hit lights a body that is not burning.',
  'status.burnShareFire': 'Share of a hit\'s Fire damage that burns on.',
  'status.burnShareRest': 'Share of the rest of a mixed hit\'s damage that burns on.',
  'status.burnCap': 'The most burn one body can carry.',
  'status.burnFloorTouch': 'Burn a fire floor lights you for on contact, per Fire rune that made it.',
  'status.burnFloorRate': 'Burn a fire floor adds each second you stand in it, per Fire rune that made it.',
  'status.wetShockMult': 'Lightning damage multiplier on wet targets.',
  'status.shatterMult': 'Earth damage multiplier on frozen targets (and the freeze ends).',
  'structures.idleDrain': 'Concentration a second each energy wall drains while it stands (a ward counts double).',
  'shapes.fireBlast': 'Multiplies the direct hit of a Fire ring and a Fire burst (one rune: 6 x this). Burning is on top.',
  'shapes.coldBlast': 'Multiplies the direct hit of a Cold ring and a Cold burst (one rune: 5 x this).',
  'shapes.streamPower': 'The Shard stream (Ice Force): its damage a second against a beam with the same runes. 1.7 = a stream that lands every shard deals what a two-rune beam does (an Ice is two runes).',
  'shapes.streamRate': 'Shards a second the Shard stream fires with one Ice. Each extra Ice fires faster (+70 % a rune), each shard a share as much lighter: the damage a second is set by streamPower.',
  'shapes.streamArc': 'The Shard stream: 1 = each shard arches out to the side and curves onto the cursor (meeting there), 0 = straight along your aim.',
  'shapes.streamLandAlong': 'The Shard stream: how far (u) past the aim point each shard\'s landing point can scatter (never short of it, so what you aim at is hit); shards come down there and end (a body in the way is hit first).',
  'shapes.streamLandAcross': 'The Shard stream: how far (u) each shard\'s landing point scatters across the aim, either side.',
  'shapes.streamArcRadius': 'The smallest radius (world units) an arcing shard of the Shard stream turns on (the front lanes); the lanes further round turn wider, up to 1.6 times it for the rear pair. It shrinks only where the cursor is too close to come round onto.',
  'shapes.streamArcOut': 'How far (world units) the rear lanes of the Shard stream float straight out before they turn; the lanes further forward float less, in proportion (0 = they turn at once).',
  'shapes.streamArcStart': 'How fast an arcing shard of the Shard stream floats out and turns, as a share of its full speed.',
  'shapes.streamArcBoost': 'Seconds an arcing shard takes to race from its float to full speed once it faces the cursor.',
  'shapes.streamArcSpread': 'The direction the outer lanes of the Shard stream leave in, turns either side of your aim (0.25 = sideways, 0.4 = behind you). The middle lanes leave at two thirds of it, the inner at a third.',
  'shapes.streamLanes4At': 'The Shard stream fires in 4 lanes (2 a side) from this many Ice.',
  'shapes.streamLanes6At': 'The Shard stream fires in 6 lanes (3 a side) from this many Ice.',
  'shapes.streamJitter': 'How far off the beat each shard of the Shard stream leaves, as a share of the gap between shots (0 = on the beat; at most 0.9).',
  'shapes.streamArcJitter': 'How far (turns) each arcing shard of the Shard stream may leave off its lane direction, either way.',
  'shapes.streamShuffle': 'The Shard stream: 1 = each round of its lanes fires in a fresh shuffled order (every lane still once a round), so the shards do not arrive in regular waves; 0 = always in the same order.',
  'shapes.streamLanes8At': 'The Shard stream fires in 8 lanes (4 a side) from this many Ice; the new pair fills in between the front and the middle lanes.',
  'shapes.streamLanes10At': 'The Shard stream fires in 10 lanes (5 a side) from this many Ice; the new pair fills in between the middle and the rear lanes.',
  'shapes.streamSettle': 'Seconds of holding the Shard stream before its aim settles from streamSpread to streamSettled (the spin-up).',
  'arms.lanceScale': 'The Ice bow Heavy: the power of its one big icicle at a full draw, against 0.45 for a Strike. It pierces everyone in its line.',
  'shapes.beamModEvery': 'Seconds between the pops of a beam\'s carried shape: Arcane\'s burst round its target, Lightning\'s jump on to the nearest other body.',
  'shapes.beamModPower': 'The power of each pop of a beam\'s carried burst or chain jump (1 = a one-shot hit).',
  'shapes.imbuePower': 'The burst (Shift+RMB, a short cone that spares allies beside and behind you) against the ring (Area), in every element. 1 = the same power.',
  'structures.arcLen': 'How long the quick Shield arc (Place, no drag) is, in world units. It stands at the cursor, centred on you.',
  'structures.arcMin': 'The nearest to you the quick Shield arc stands, in world units.',
  'structures.arcZone': 'A Shield Place pressed within this many world units of you is always the arc (or the ring): it never draws a line.',
  'structures.arcRadial': 'A Shield Place pressed further out whose first move is this close to straight toward or away from you (sine of the angle; 0.5 = 30°) is the arc; any other move draws a line.',
  'structures.ringRadius': 'How far from you the closed Shield ring (Area) stands, in world units.',
  'structures.turretInterval': 'Seconds between turret shots.',
  'waves.lull': 'Seconds of preparation before each wave (after the first).',
};

const list: Tunable[] = [];
let revision = 0;

/** Goes up whenever a tunable is set: a cheap way to see that the tuning may have changed. */
export function tuningRevision(): number { return revision; }

function range(def: number): [number, number, number] {
  if (def === 0) return [0, 20, 0.5];
  if (Number.isInteger(def) && def >= 2) return [0, Math.max(10, def * 4), 1];
  if (def < 0.1) return [0, def * 5, 0.001];
  if (def < 1) return [0, Math.max(1, def * 4), 0.01];
  return [0, def * 4, 0.05];
}

function add(id: string, group: string, obj: Record<string, unknown>, key: string): void {
  const def = obj[key] as number;
  const [min, max, step] = range(def);
  list.push({
    id, group, label: id.split('.').slice(1).join(' '), def, min, max, step, help: TUNING_HELP[id],
    get: () => obj[key] as number,
    set: (v: number) => { obj[key] = v; revision++; },
  });
}

/** Adds every numeric leaf of `obj` (one level of nesting) under `prefix`. */
function table(prefix: string, group: string, obj: Record<string, unknown>): void {
  for (const k of Object.keys(obj)) {
    const v = obj[k];
    if (typeof v === 'number') add(`${prefix}.${k}`, group, obj, k);
    else if (v && typeof v === 'object' && !Array.isArray(v)) {
      const sub = v as Record<string, unknown>;
      for (const k2 of Object.keys(sub)) if (typeof sub[k2] === 'number') add(`${prefix}.${k}.${k2}`, group, sub, k2);
    }
  }
}

table('runes', 'Runes', RUNES as unknown as Record<string, unknown>);
table('rhythm', 'Cast rhythm', RHYTHM as unknown as Record<string, unknown>);
table('damage', 'Damage per rune', DAMAGE as unknown as Record<string, unknown>);
table('combat', 'Damage per rune', COMBAT as unknown as Record<string, unknown>);
table('status', 'Statuses', STATUS as unknown as Record<string, unknown>);
table('shapes', 'Spell shapes', SHAPES as unknown as Record<string, unknown>);
table('structures', 'Shield & Sigil', STRUCT as unknown as Record<string, unknown>);
table('nav', 'Enemy nav', NAV as unknown as Record<string, unknown>);
table('arms', 'Weapons & guards', ARMS as unknown as Record<string, unknown>);
table('body', 'Bodies', BODY as unknown as Record<string, unknown>);
table('surface', 'Surfaces', SURFACE as unknown as Record<string, unknown>);
table('waves', 'Waves', WAVE_TIMES as unknown as Record<string, unknown>);
table('perks', 'Survive power-ups', PERKS as unknown as Record<string, unknown>);
for (const a of ARCHETYPES) {
  if (a.id === 'none') continue;
  for (const k of ['hp', 'speed', 'damage', 'windup', 'cooldown', 'reach', 'knockback']) add(`enemy.${a.id}.${k}`, `Enemy: ${a.name}`, a as unknown as Record<string, unknown>, k);
}

export function tunables(): readonly Tunable[] { return list; }

export function findTunable(id: string): Tunable | undefined { return list.find((t) => t.id === id); }

/** Values that differ from the defaults, by id. */
export function overrides(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of list) if (t.get() !== t.def) out[t.id] = t.get();
  return out;
}

/** Applies a map of id -> value (unknown ids are ignored, and returned). */
export function applyOverrides(o: Record<string, number>): string[] {
  const unknown: string[] = [];
  for (const id of Object.keys(o)) {
    const t = findTunable(id);
    if (t && typeof o[id] === 'number' && Number.isFinite(o[id])) t.set(o[id]); else unknown.push(id);
  }
  return unknown;
}

export function resetTuning(): void { for (const t of list) t.set(t.def); }

/** FNV-1a over the sorted overrides: 0 for the defaults. Two runs agree only if this matches. */
export function tuningHash(): number {
  const o = overrides(), ids = Object.keys(o).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (!ids.length) return 0;
  let h = 0x811c9dc5;
  for (const ch of ids.map((id) => `${id}=${o[id]}`).join(';')) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193);
  return h >>> 0;
}

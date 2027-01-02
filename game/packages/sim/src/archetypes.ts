/**
 * Enemy archetypes (docs/explorations/2026-11-03-encounters.md).
 * Each asks the players one readable question. Pure data: behaviour is in enemies.ts, and hit.ts
 * reads the defensive fields (the shieldbearer's guard, the imp's weaknesses).
 * Every dangerous attack has a 0.6-1.2 s telegraph. Speeds were set at ~70-80% of a wizard's when that was 4.2 u/s; a wizard now outruns them by more (BODY.walkSpeed).
 * The art names them: swarmers are goblins, casters are archers.
 */
/** `lob` throws a pot to a spot, `call` blows for help, `great` shoots the turning crossbow, `none` never strikes (jobs.ts). */
export const ATTACK = { melee: 0, slam: 1, bolt: 2, grab: 3, lob: 4, call: 5, great: 6, none: 7 } as const;

export interface Archetype {
  id: string;
  name: string;
  question: string;
  radius: number; hp: number; speed: number;
  /** Half the width it is drawn at, u: how far an enemy likes to keep from the next one's (body-ticks.ts spread). None: only `radius` keeps them apart. */
  space?: number;
  /** Shoves lighter enemies out of its way, and is never shoved by them (body-ticks.ts). */
  heavy?: boolean;
  /** Comes at you in a fan with the others of its kind, each at its own pace, not straight in (fan.ts). */
  fans?: boolean;
  attack: number;
  /** Start the wind-up within this gap (bolt and grab: distance). */
  reach: number;
  windup: number; cooldown: number;
  damage: number; knockback: number;
  slamRadius?: number;
  /** Slam: its circle goes after who it is meant for, and ahead of them, until a little over half of the wind-up is gone: a root feeling its way under the ground (roots.ts). */
  burrows?: boolean;
  /** Slam: how fast its shockwave rolls out from the fists, u/s. */
  slamSpeed?: number;
  bolt?: { speed: number; keepAway: number; /** Slower than an arrow, and magic to look at (enemies.ts looseBolt). */ magic?: boolean };
  grab?: { dashSpeed: number; dashTime: number; dragSpeed: number; hold: number; breakDamage: number };
  /** Runs at whoever is between `from` and `to` u away, straight, `speed` u/s for at most `time` s, and hits the first it meets for `damage`: the way out is to the side. `rest`: s on its feet between two.
   * `leaps`: a small, quick one, unmarked on the ground and only where enemies hunt (mode.ts hunts), with `rest` up to twice as long, each their own. */
  charge?: { from: number; to: number; windup: number; speed: number; time: number; damage: number; rest: number; leaps?: boolean; /** It runs its line to the end, throws whoever it meets aside, and leaves thorns behind it (boars.ts). */ thorns?: boolean };
  /** A frontal guard (half angle in turns) that turns slowly (turns per second). `opens`: s after its blow that it is out of the way. `holds`: the damage it stops before whoever carries it is beaten off his feet (JOBS.guardLeaks, guardFloors). */
  guard?: { half: number; turnRate: number; opens?: number; holds: number };
  /** How far it likes to be from who it is after, u, for one that keeps back without a bolt's `keepAway`. */
  keeps?: number;
  /** Lob: how wide its burst is, u. */
  lob?: { radius: number };
  /** Call: who comes, how many (one more for each wizard after the first), how often in its life, the damage that breaks it off, and the s until it tries again after that. */
  calls?: { arch: number; n: number; most: number; breakDamage: number; retry: number; /** They are his own, let out beside him, and no more than JOBS.swarms at once. */ beside?: boolean };
  /** Somebody rides on its back and shoots arrows: one every so many s at who it is after within `reach` u, as strong as an archer's `damage`. */
  rider?: { every: number; reach: number; damage: number };
  /** Its blow is one move of the whole body: from its wind-up until this many s after it lands it neither turns nor walks, so it first faces who it strikes at. */
  plants?: number;
  /** How fast it turns (turns/s), if not at once. */
  turn?: number;
  /** Imp: fire does nothing and it can't burn; cold hurts more; getting wet hurts; its bite burns for so much more, over so many s. */
  fireMult?: number; coldMult?: number; burnImmune?: boolean; soakDamage?: number; hitBurn?: readonly [damage: number, seconds: number];
  /** Torchbearer: soaked this far (0..1, soakOf) its torch is out and it is beaten, whatever its health (the view has it run off: view3d/torchbearers.ts). */
  putOut?: number;
  /** A Water spray with no Fire in it soaks it whole, however many stand in front of it (others get COMBAT.sprayFalloff). */
  soaksThrough?: boolean;
  /** Floor that burns doesn't hurt it; any other fire does. */
  wadesFire?: boolean;
  /** Torchbearer: the newest flame within `sight` u draws it, at `rush` times its pace, and it stands round it, `ring` u off its edge; it still strikes whoever comes within `snap` u. */
  lured?: { sight: number; rush: number; snap: number; ring: number };
  /** Runs to a war drum and beats it while a fight is on (war-drum.ts). */
  drums?: boolean;
  /** Leans towards Life: goes for whoever cast it last (roots.ts). */
  leans?: boolean;
  /** Never attacks or walks (straw targets, brambles, vine knots). */
  passive?: boolean;
  /** Clear of bodies (the drum's straw, the ward line's heap): blows and spells reach it, bodies pass it. */
  hung?: boolean;
  /** Stands in the place's own stone, which leaves it where it is: what reaches its edge reaches it (effects.ts clearTo). */
  inStone?: boolean;
  /** Nothing moves it: not blows, not other bodies (brambles, like the Sanctum's dummies). */
  rooted?: boolean;
  /** Only its own fight moves it: by itself it does nothing, so the Tools panel doesn't offer it. */
  staged?: boolean;
  /** No part of any fight: nothing hurts, moves, heals or marks it, and no enemy looks for it (the goblin tied at the gate). */
  apart?: boolean;
  /** Whatever hits it does nothing to it, but it notices (Bodies.lastHit): the ox (ox.ts). */
  shrugs?: boolean;
  /** Only fire hurts it (a bramble): every other element, and every blow, does nothing. */
  onlyFire?: boolean;
  /** Only Earth moves it (the armillary's loose ring, court-ring.ts): everything else glances off, and nothing hurts it. */
  onlyEarth?: boolean;
  /** Wood: Fire, Water and Earth do to it what doors.ts says, and everything else stops at it. */
  wood?: boolean;
  /** Only Arcane touches it (a portal's tear, enemy-magic.ts): everything else goes through it, and Arcane does it no damage. */
  onlyArcane?: boolean;
  /**
   * Fights on the wizards' side (spawn.ts spawnAlly): it goes for the nearest enemy within this many units of itself,
   * and stands (or keeps its mode's post, mode.ts EnemyRules.allyPost) while none is.
   */
  sight?: number;
}

export const ARCHETYPES: readonly Archetype[] = [
  { id: 'none', name: '', question: '', radius: 0.4, hp: 1, speed: 0, attack: 0, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0 },
  { id: 'swarmer', name: 'Goblin', question: 'Can you hit many at once?', radius: 0.3, space: 0.55, fans: true, drums: true, hp: 30, speed: 3.2, attack: ATTACK.melee, reach: 0.3, windup: 0.6, cooldown: 0.9, damage: 5, knockback: 3 },
  { id: 'brute', name: 'Brute', question: 'Can you sustain damage and protect its target?', radius: 0.85, space: 1.1, heavy: true, hp: 345, speed: 1.8, attack: ATTACK.slam, reach: 2.6, windup: 1.1, cooldown: 1.8, damage: 38, knockback: 16, slamRadius: 2.1, slamSpeed: 14 },
  { id: 'shieldbearer', name: 'Shieldbearer', question: 'Can you go around?', radius: 0.55, space: 0.7, hp: 135, speed: 2.2, attack: ATTACK.melee, reach: 0.4, windup: 0.8, cooldown: 1.2, damage: 18, knockback: 8, guard: { half: 0.18, turnRate: 0.24, holds: 40 } },
  { id: 'caster', name: 'Archer', question: 'Can you reach past the front?', radius: 0.4, space: 0.55, hp: 68, speed: 2.4, attack: ATTACK.bolt, reach: 11, windup: 1.0, cooldown: 2.4, damage: 16, knockback: 4, bolt: { speed: 12, keepAway: 8 } },
  { id: 'grabber', name: 'Grabber', question: 'Can you rescue?', radius: 0.45, space: 0.6, hp: 90, speed: 2.8, attack: ATTACK.grab, reach: 5, windup: 0.8, cooldown: 3, damage: 13, knockback: 9, grab: { dashSpeed: 12, dashTime: 0.55, dragSpeed: 2.3, hold: 3.5, breakDamage: 25 } },
  { id: 'imp', name: 'Fire imp', question: 'Do you read the battlefield?', radius: 0.36, space: 0.5, hp: 60, speed: 3.0, attack: ATTACK.melee, reach: 0.3, windup: 0.6, cooldown: 1.0, damage: 9, knockback: 2, fireMult: 0, coldMult: 2.5, burnImmune: true, soakDamage: 14, hitBurn: [18, 3] },
  // A thornbush only fire clears (spawnable from the F3 Tools panel), and a goblin stuffed
  // with straw (the drill yard's targets and heavy sack). Their slots stay put: every later arch id is in the hashes.
  { id: 'bramble', name: 'Bramble', question: 'Can you burn it?', radius: 0.45, hp: 10, speed: 0, attack: ATTACK.melee, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true, onlyFire: true },
  { id: 'straw', name: 'Straw goblin', question: 'Can you hit it?', radius: 0.3, hp: 12, speed: 0, attack: ATTACK.melee, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true },
  // The infirmary's (infirmary.ts): a knot of the vines choking the well and its lines; blows cut it, and its thorns bite back.
  { id: 'vine', name: 'Vine knot', question: 'Can you cut it?', radius: 0.45, hp: 12, speed: 0, attack: ATTACK.melee, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true },
  // An academy soldier on your side (walk B's ambush, the ward line's guards): spawned as an ally, never as a foe.
  // Alone he loses to three goblins; with a wizard fighting or healing beside him he holds.
  { id: 'soldier', name: 'Soldier', question: 'Can you keep him standing?', radius: 0.45, hp: 120, speed: 2.8, attack: ATTACK.melee, reach: 0.45, windup: 0.5, cooldown: 1.0, damage: 6, knockback: 4, sight: 9 },
  // The practice drum's (drum.ts): its own brass body, solid and never hurt, and the straw goblins hanging from its arms.
  { id: 'drum', name: 'Practice drum', question: 'Can you crack it?', radius: 1, hp: 999, speed: 0, attack: ATTACK.melee, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true },
  { id: 'hung', name: 'Hung straw', question: 'Both at once?', radius: 0.3, hp: 999, speed: 0, attack: ATTACK.melee, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, hung: true },
  // The sergeant (bout.ts in the yard and battery-guard.ts at the battery move and swing her themselves).
  { id: 'sergeant', name: 'Sergeant', question: 'Can you hop it?', radius: 0.7, hp: 999, speed: 0, attack: ATTACK.melee, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true, sight: 0.01 },
  // The log cart on the ward line (flame.ts): only Fire touches it, and goblins stand in it to stamp it out.
  { id: 'heap', name: 'Heap', question: 'Can you keep it burning?', radius: 1, hp: 999, speed: 0, attack: ATTACK.melee, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true, hung: true, onlyFire: true },
  // The road to the infirmary (road.ts): knots of the thorn vines across the road.
  { id: 'thorns', name: 'Road thorns', question: 'Can you sweep it?', radius: 0.35, hp: 4, speed: 0, attack: ATTACK.melee, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true },
  // The hurt at the infirmary's well (patients.ts): a soldier who can't fight. He walks where he is told and sees no enemy.
  { id: 'patient', name: 'Hurt soldier', question: 'Whom first?', radius: 0.45, hp: 120, speed: 3.6, attack: ATTACK.melee, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, sight: 0.01 },
  // Someone you follow (guide.ts): faster than a wizard walks, fights nobody.
  { id: 'guide', name: 'Guide', question: 'This way?', radius: 0.45, hp: 120, speed: 7.3, attack: ATTACK.melee, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, sight: 0.01, turn: 2 },
  // The goblin and the guard of the fight at the main gate (gate-fight.ts): there to be seen.
  { id: 'actor', name: 'Actor', question: 'What did that?', radius: 0.45, hp: 999, speed: 0, attack: ATTACK.melee, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true, apart: true, sight: 0.01 },
  // The battery's dead crystal while it waits for Fire (battery-waves.ts): it stands in its well's stone, a little wider than it.
  { id: 'crystal', name: 'Crystal', question: 'Can you light it?', radius: 2.8, hp: 999, speed: 0, attack: ATTACK.melee, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true, hung: true, inStone: true, onlyFire: true },
  // A small goblin with a torch and a bundle of straw: any flame draws it, Water puts its torch out. Six of them take over 15 s to kill a wizard who stands still.
  { id: 'torchbearer', name: 'Torchbearer', question: 'What does it want?', radius: 0.5, hp: 18, speed: 3.2, attack: ATTACK.melee, reach: 0.1, windup: 0.5, cooldown: 2.6, damage: 2, knockback: 1, wadesFire: true, hitBurn: [1, 0.8], putOut: 0.65, soaksThrough: true, lured: { sight: 16, rush: 1.35, snap: 1.3, ring: 0.9 } },
  // The burning yard's straw (yard-fire.ts): bodies pass over it, nothing hurts it, and Water, blows or Fire do to it what that file says.
  { id: 'bale', name: 'Straw bale', question: 'Can you put it out?', radius: 1, hp: 999, speed: 0, attack: ATTACK.melee, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true, hung: true, soaksThrough: true },
  // A goblin who holds magic (enemy-magic.ts): a pane of glass, a portal. With no portal to hold he looses bolts from behind his glass.
  { id: 'shaman', name: 'Goblin shaman', question: 'What is he holding?', radius: 0.4, space: 0.6, hp: 60, speed: 2.4, attack: ATTACK.bolt, reach: 10, windup: 1.2, cooldown: 3, damage: 14, knockback: 3, bolt: { speed: 9, keepAway: 8, magic: true } },
  // A stretch of an open portal: what spells meet of it.
  { id: 'tear', name: 'Portal', question: 'What shuts it?', radius: 0.7, hp: 999, speed: 0, attack: ATTACK.melee, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true, hung: true, onlyArcane: true },
  // A stretch of the armillary's ring where it hangs in the paving (court-ring.ts).
  { id: 'ring', name: 'Loose ring', question: 'What shifts it?', radius: 0.9, hp: 999, speed: 0, attack: ATTACK.melee, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true, inStone: true, onlyEarth: true },
  // The shadow town's (trip.ts): a shape that comes out of the dark and loses its smoke in a lit lamp's light, and the lamps, which only Fire touches.
  { id: 'shade', name: 'Shade', question: 'Where will it stand up?', radius: 0.4, space: 0.6, fans: true, hp: 45, speed: 4.4, attack: ATTACK.melee, reach: 0.4, windup: 0.75, cooldown: 1.1, damage: 9, knockback: 2 },
  { id: 'lamp', name: 'Dark lamp', question: 'Can you light it?', radius: 0.45, hp: 999, speed: 0, attack: ATTACK.melee, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true, onlyFire: true },
  // The dead and the sun cult (foes.ts, their test room). They fight as goblins, brutes and shamans do for now: what each of them asks of you is still to be designed.
  { id: 'skeleton', name: 'Skeleton', question: 'Can you hit many at once?', radius: 0.3, space: 0.6, fans: true, hp: 24, speed: 3.2, attack: ATTACK.melee, reach: 0.9, windup: 0.6, cooldown: 0.9, damage: 5, knockback: 3, charge: { from: 2.5, to: 6, windup: 0.4, speed: 14, time: 0.55, damage: 6, rest: 2, leaps: true } },
  { id: 'cultist', name: 'Cultist', question: 'Can you hit many at once?', radius: 0.35, space: 0.6, fans: true, hp: 45, speed: 3.0, attack: ATTACK.melee, reach: 0.35, windup: 0.6, cooldown: 1.0, damage: 7, knockback: 3 },
  { id: 'cult-bruiser', name: 'Cult bruiser', question: 'Can you keep away?', radius: 0.5, space: 0.8, hp: 130, speed: 2.4, attack: ATTACK.melee, reach: 0.9, windup: 0.6, cooldown: 1.4, damage: 16, knockback: 9, charge: { from: 3.5, to: 7, windup: 0.75, speed: 11, time: 0.7, damage: 14, rest: 3 } },
  { id: 'cult-priest', name: 'Masked priest', question: 'Can you reach past the front?', radius: 0.4, space: 0.7, hp: 80, speed: 2.3, attack: ATTACK.bolt, reach: 10, windup: 0.8, cooldown: 3, damage: 14, knockback: 3, bolt: { speed: 9, keepAway: 8, magic: true } },
  { id: 'necromancer', name: 'Necromancer', question: 'Can you reach past the front?', radius: 0.55, space: 0.8, hp: 220, speed: 2.0, attack: ATTACK.bolt, reach: 10, windup: 0.8, cooldown: 2.6, damage: 18, knockback: 4, bolt: { speed: 9, keepAway: 7, magic: true } },
  { id: 'dead-knight', name: 'Dead knight', question: 'Can you step aside?', radius: 0.85, space: 1.1, heavy: true, hp: 345, speed: 2.0, attack: ATTACK.melee, reach: 1.2, windup: 0.7, cooldown: 1.6, damage: 30, knockback: 14, charge: { from: 4, to: 9, windup: 0.95, speed: 13, time: 0.8, damage: 26, rest: 2 } },
  // The goblins with a job (jobs.ts).
  { id: 'hornblower', name: 'Horn blower', question: 'Can you reach him in time?', radius: 0.4, space: 0.6, hp: 45, speed: 2.8, attack: ATTACK.call, reach: 18, windup: 2.4, cooldown: 9, damage: 0, knockback: 0, keeps: 9, calls: { arch: 1, n: 3, most: 2, breakDamage: 12, retry: 4 } },
  { id: 'wheeler', name: 'Wheel bearer', question: 'Can you get round him?', radius: 0.55, space: 0.8, hp: 140, speed: 2.1, attack: ATTACK.melee, reach: 0.5, windup: 0.65, cooldown: 1.7, damage: 10, knockback: 14, guard: { half: 0.2, turnRate: 0.22, opens: 0.85, holds: 60 } },
  { id: 'firepot', name: 'Fire pot goblin', question: 'Can you keep moving?', radius: 0.35, space: 0.55, hp: 40, speed: 3.0, attack: ATTACK.lob, reach: 9, windup: 0.7, cooldown: 2.8, damage: 8, knockback: 0, keeps: 6.5, lob: { radius: 1.5 } },
  { id: 'drummer', name: 'Drummer', question: 'Who do you go for first?', radius: 0.45, space: 0.65, hp: 60, speed: 2.8, attack: ATTACK.none, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, keeps: 8 },
  { id: 'boltcart', name: 'Bolt carrier', question: 'Can you stay off his line?', radius: 0.6, space: 0.9, hp: 90, speed: 1.4, attack: ATTACK.great, reach: 14, windup: 1.1, cooldown: 3.4, damage: 38, knockback: 14, turn: 0.13 },
  { id: 'carrier', name: 'Brute with a rider', question: 'Can you watch two at once?', radius: 0.85, space: 1.1, heavy: true, hp: 345, speed: 3, attack: ATTACK.slam, reach: 2, windup: 0.6, cooldown: 1.5, plants: 0.7, damage: 38, knockback: 16, slamRadius: 2.1, slamSpeed: 14, rider: { every: 3, reach: 12, damage: 12 } },
  { id: 'beekeeper', name: 'Beekeeper', question: 'Can you burn them out?', radius: 0.4, space: 0.6, hp: 55, speed: 2.8, attack: ATTACK.call, reach: 13, windup: 1.6, cooldown: 7, damage: 0, knockback: 0, keeps: 8, calls: { arch: 40, n: 1, most: 99, breakDamage: 14, retry: 3, beside: true } },
  { id: 'bees', name: 'Bees', question: 'Fire, or run?', radius: 0.35, space: 0.7, hp: 12, speed: 4.3, attack: ATTACK.melee, reach: 0.15, windup: 0.4, cooldown: 0.8, damage: 4, knockback: 0 },
  { id: 'wardrum', name: 'War drum', question: 'Can you stop them beating it?', radius: 0.7, hp: 90, speed: 0, attack: ATTACK.melee, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true, calls: { arch: 1, n: 3, most: 2, breakDamage: 0, retry: 0 } },
  // Whoever is caught where a fight is (bystanders.ts): walks about their day, and no part of any fight.
  { id: 'bystander', name: 'Villager', question: 'Who lives here?', radius: 0.45, hp: 999, speed: 3.6, attack: ATTACK.melee, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, apart: true, sight: 0.01 },
  // The gang's chief: carried about in an armchair (chair.ts), and once he has to walk, a brute who is quicker on his feet than he looks, and runs at whoever keeps away from him.
  { id: 'chief', name: 'The chief', question: 'Who is holding him up?', radius: 0.8, space: 1, heavy: true, hp: 520, speed: 2.7, attack: ATTACK.slam, reach: 2.4, windup: 0.9, cooldown: 1.5, damage: 30, knockback: 14, slamRadius: 2, slamSpeed: 14, charge: { from: 3.4, to: 10, windup: 0.8, speed: 13, time: 0.85, damage: 24, rest: 0.9 } },
  // A stretch of the ox who follows a bell (ox.ts): what spells and blades meet of him.
  { id: 'ox', name: 'Ox', question: 'Where is his bell?', radius: 2, hp: 999, speed: 0, attack: ATTACK.melee, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, shrugs: true, sight: 0.01 },
  // What the furrow woke (roots.ts, boars.ts).
  { id: 'rootwalker', name: 'Rootwalker', question: 'Can you drop them together?', radius: 0.7, space: 1.1, hp: 115, speed: 1.9, attack: ATTACK.slam, reach: 5.5, windup: 1.0, cooldown: 2.0, plants: 0.7, damage: 19, knockback: 6, slamRadius: 1.25, slamSpeed: 13, burrows: true, leans: true, fireMult: 1.5 },
  { id: 'pod', name: 'Seed pod', question: 'Can you get to it in time?', radius: 0.3, hp: 5, speed: 0, attack: ATTACK.none, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, rooted: true },
  { id: 'rootling', name: 'Small rootwalker', question: 'Did you miss one?', radius: 0.32, space: 0.75, hp: 30, speed: 3.1, attack: ATTACK.melee, reach: 0.4, windup: 0.6, cooldown: 1.1, damage: 6, knockback: 2, leans: true, fireMult: 1.5 },
  { id: 'boar', name: 'Hedge boar', question: 'Where will its line run?', radius: 0.6, space: 0.8, hp: 155, speed: 3.6, attack: ATTACK.melee, reach: 0.4, windup: 0.5, cooldown: 1.0, damage: 10, knockback: 8, keeps: 7, charge: { from: 3.5, to: 12, windup: 1.0, speed: 13, time: 1.15, damage: 24, rest: 1.2, thorns: true } },
  { id: 'great-boar', name: 'Great hedge boar', question: 'What can stop it?', radius: 1.05, space: 1.4, heavy: true, hp: 290, speed: 3.0, attack: ATTACK.melee, reach: 0.7, windup: 0.7, cooldown: 1.4, damage: 20, knockback: 14, keeps: 8, charge: { from: 4, to: 15, windup: 1.3, speed: 14, time: 1.35, damage: 26, rest: 3.4, thorns: true } },
  // The last fight of the furrow (furrow-yard.ts): the yoke on the ox's neck, a root it holds him by, and the tip of a creeping fern.
  { id: 'yoke', name: 'The yoke', question: 'When does it open?', radius: 2.5, hp: 400, speed: 0, attack: ATTACK.none, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true, hung: true },
  { id: 'yoke-root', name: 'Root', question: 'Is it tight?', radius: 0.6, hp: 50, speed: 0, attack: ATTACK.none, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true, hung: true, fireMult: 1.5 },
  { id: 'fern', name: 'Creeping fern', question: 'How many are on him?', radius: 0.6, hp: 16, speed: 0, attack: ATTACK.none, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true, hung: true, fireMult: 1.5 },
  // The stag at the old stones (stag.ts): what lies there while the smoke is off it, who the herd's blows come from, and the wolves the lamps keep out.
  { id: 'stag', name: 'The white stag', question: 'What can stop it?', radius: 1.15, hp: 780, speed: 0, attack: ATTACK.melee, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true },
  { id: 'herd', name: 'The herd', question: 'Where will it run?', radius: 0.4, hp: 999, speed: 0, attack: ATTACK.melee, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, hung: true, apart: true, sight: 0.01 },
  { id: 'wolf', name: 'Smoke wolf', question: 'Are you in the light?', radius: 0.5, space: 0.95, fans: true, hp: 48, speed: 4.6, attack: ATTACK.melee, reach: 0.7, windup: 0.55, cooldown: 1.2, damage: 9, knockback: 6, charge: { from: 3, to: 6.5, windup: 0.5, speed: 13, time: 0.6, damage: 10, rest: 2.4, leaps: true } },
  // The wolves on the lamps' land's open roads after dark (wolves.ts).
  { id: 'grey-wolf', name: 'Wolf', question: 'Who holds the fire?', radius: 0.5, space: 0.95, fans: true, hp: 42, speed: 7, attack: ATTACK.melee, reach: 1.3, windup: 0.55, cooldown: 1.2, damage: 9, knockback: 6, charge: { from: 3, to: 6.5, windup: 0.5, speed: 13, time: 0.6, damage: 10, rest: 2.4, leaps: true } },
  // The oath (doors.ts, oath-king.ts): half of a door the dead carry, King Sverre, and the knights who keep him in.
  { id: 'door', name: 'Door', question: 'Fire, Water or Earth?', radius: 0.62, hp: 999, speed: 0, attack: ATTACK.none, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true, staged: true, hung: true, wood: true },
  { id: 'king', name: 'King Sverre', question: 'When does his ring open?', radius: 1.1, hp: 700, speed: 0, attack: ATTACK.none, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true, staged: true },
  { id: 'yrsa', name: 'Yrsa', question: 'Who holds the way out?', radius: 0.85, hp: 345, speed: 0, attack: ATTACK.none, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, shrugs: true, sight: 0.01 },
  { id: 'oath-knight', name: 'Sworn knight', question: 'Whom have you won?', radius: 0.85, hp: 345, speed: 0, attack: ATTACK.none, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, shrugs: true, sight: 0.01 },
  // The war (sledge.ts, buckets.ts): a piece of the wagon's ice, the warlord, the goblin who reads him the letters, and the ones who pour the ice on.
  { id: 'ice-wall', name: 'Ice', question: 'Fire, or a rock?', radius: 1.2, hp: 999, speed: 0, attack: ATTACK.none, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true, hung: true },
  { id: 'warlord', name: 'The warlord', question: 'Where is his ice thin?', radius: 1.05, space: 1.3, heavy: true, hp: 900, speed: 2.7, attack: ATTACK.none, reach: 5, windup: 1, cooldown: 1, damage: 0, knockback: 0, wadesFire: true, keeps: 3.5 },
  { id: 'reader', name: 'The reader', question: 'What does it say?', radius: 0.4, hp: 999, speed: 0, attack: ATTACK.none, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true, hung: true, apart: true, sight: 0.01 },
  { id: 'bucketer', name: 'Bucket goblin', question: 'Can you stop him pouring?', radius: 0.35, space: 0.6, hp: 45, speed: 3.6, attack: ATTACK.none, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0 },
  // The spare sun (sun.ts): the cult's high priest, a big brass mirror, and a cultist who has thrown off his hood and runs.
  { id: 'sunpriest', name: 'The high priest', question: 'Where does his light come from?', radius: 0.6, space: 0.9, heavy: true, hp: 620, speed: 3.4, attack: ATTACK.none, reach: 5, windup: 1, cooldown: 1, damage: 0, knockback: 0, wadesFire: true },
  { id: 'mirror', name: 'Sun mirror', question: 'Which one first?', radius: 1.1, hp: 210, speed: 0, attack: ATTACK.none, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true },
  { id: 'runaway', name: 'Cultist without a hood', question: 'Is he running home?', radius: 0.35, hp: 999, speed: 6.4, attack: ATTACK.none, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true, hung: true, apart: true, sight: 0.01 },
  { id: 'pupil', name: 'Pupil', question: 'Whose turn is it?', radius: 0.35, space: 0.6, hp: 32, speed: 4, attack: ATTACK.melee, reach: 1.1, windup: 0.4, cooldown: 1.3, damage: 6, knockback: 1 },
  { id: 'vidar', name: 'Vidar', question: 'When does he let go of his Shield?', radius: 0.5, space: 0.9, hp: 500, speed: 0, attack: ATTACK.none, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true },
  // The Landlord of the drowned village (landlord.ts), who moves him.
  { id: 'landlord', name: 'The Landlord', question: 'What lays him bare?', radius: 1.15, hp: 760, speed: 0, attack: ATTACK.none, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true, heavy: true },
  // A robber who isn't a goblin: he rents a house in the drowned street, and shoots a crossbow from its door (tenants.ts).
  { id: 'highwayman', name: 'Highwayman', question: 'Who stands behind you?', radius: 0.42, space: 0.7, hp: 90, speed: 3, attack: ATTACK.bolt, reach: 15, windup: 1.2, cooldown: 3.2, damage: 24, knockback: 6, bolt: { speed: 20, keepAway: 5 } },
  // The pike of the lake (pike.ts), which moves it.
  { id: 'pike', name: 'The pike', question: 'What can stop it in the air?', radius: 0.9, hp: 260, speed: 0, attack: ATTACK.none, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true, heavy: true },
  { id: 'dead-drummer', name: 'Dead drummer', question: 'Can you reach the drum?', radius: 0.45, hp: 160, speed: 0, attack: ATTACK.none, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, staged: true },
  // The supper bell (bell.ts): the troll, the Cook, his gate, a leg of his tower, the wrapped link, and a goblin under a pot lid.
  { id: 'bell-troll', name: 'The troll', question: 'Whom does it stand beside?', radius: 1.6, heavy: true, hp: 1100, speed: 0, attack: ATTACK.none, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true, staged: true },
  { id: 'bell-cook', name: 'The Cook', question: 'Who knocks his lid off?', radius: 0.6, hp: 900, speed: 0, attack: ATTACK.none, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, staged: true },
  { id: 'bell-gate', name: 'The gate', question: 'Who can break it?', radius: 0.9, hp: 9999, speed: 0, attack: ATTACK.none, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true, staged: true, fireMult: 1.5 },
  { id: 'bell-leg', name: "The tower's leg", question: 'Who holds the glass?', radius: 0.4, hp: 85, speed: 0, attack: ATTACK.none, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true, staged: true, fireMult: 1.5 },
  { id: 'bell-link', name: 'A wrapped link', question: 'What is under the straw?', radius: 0.7, hp: 9999, speed: 0, attack: ATTACK.none, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, rooted: true, hung: true, staged: true },
  { id: 'bell-lid', name: 'Goblin under a lid', question: 'What do they run into?', radius: 0.4, hp: 40, speed: 0, attack: ATTACK.none, reach: 0, windup: 1, cooldown: 1, damage: 0, knockback: 0, passive: true, staged: true },
  // The sworn knights of "The oath" (oath-land.ts): what may be won from each of them. They come at you on foot, and one blow of theirs is a long time in the making.
  { id: 'oath-sword', name: 'Sworn knight', question: 'Can you beat him fairly?', radius: 0.85, space: 1.1, heavy: true, hp: 230, speed: 2.1, attack: ATTACK.melee, reach: 1.3, windup: 0.95, cooldown: 2.1, damage: 24, knockback: 10 },
  { id: 'oath-spear', name: 'Sworn brother with a fork', question: 'Which side is his brother on?', radius: 0.85, space: 1.1, heavy: true, hp: 230, speed: 1.7, attack: ATTACK.melee, reach: 3.4, windup: 1, cooldown: 1.9, damage: 20, knockback: 9 },
  { id: 'oath-shield', name: 'Sworn brother with a shield', question: 'Can you get him out of the way?', radius: 0.85, space: 1.1, heavy: true, hp: 345, speed: 3, attack: ATTACK.melee, reach: 1.1, windup: 0.9, cooldown: 2.6, damage: 12, knockback: 16 },
  // The shades who aren't the small ones (shades.ts).
  { id: 'follower', name: 'Follower', question: 'Where have you been?', radius: 0.45, space: 0.7, hp: 110, speed: 5, attack: ATTACK.melee, reach: 0.8, windup: 0.5, cooldown: 1.1, damage: 13, knockback: 4 },
  { id: 'tall-shade', name: 'Tall shade', question: 'How near do you dare to stand?', radius: 0.7, space: 1, heavy: true, hp: 260, speed: 2.6, attack: ATTACK.none, reach: 9, windup: 0.9, cooldown: 2, damage: 24, knockback: 8 },
  // The highwaymen (gang.ts has their plan, and what each does besides its own blow).
  { id: 'crossbow', name: 'Crossbowman', question: 'Who stands behind you?', radius: 0.42, space: 0.7, hp: 75, speed: 3, attack: ATTACK.bolt, reach: 15, windup: 1.1, cooldown: 2.8, damage: 15, knockback: 5, bolt: { speed: 20, keepAway: 8 } },
  { id: 'roper', name: 'Roper', question: 'What is across your way?', radius: 0.34, space: 0.6, hp: 48, speed: 3.4, attack: ATTACK.melee, reach: 0.4, windup: 0.55, cooldown: 1.1, damage: 6, knockback: 3 },
  { id: 'doorwoman', name: 'Woman with the coach door', question: 'Can you get round the door?', radius: 0.6, space: 0.85, hp: 210, speed: 2.4, turn: 0.6, attack: ATTACK.melee, reach: 0.9, windup: 0.75, cooldown: 1.4, damage: 18, knockback: 9 },
  { id: 'fencer', name: 'Fencer', question: 'What can he not step aside from?', radius: 0.38, space: 0.65, hp: 105, speed: 3.8, attack: ATTACK.melee, reach: 0.9, windup: 0.4, cooldown: 1.3, damage: 11, knockback: 4, charge: { from: 2.6, to: 6.5, windup: 0.45, speed: 15, time: 0.45, damage: 17, rest: 2.4, leaps: true } },
  { id: 'captain', name: 'The captain', question: 'Who tells them when?', radius: 0.7, space: 1, heavy: true, hp: 400, speed: 2.5, keeps: 8.5, attack: ATTACK.melee, reach: 1.1, windup: 0.8, cooldown: 1.5, damage: 24, knockback: 12 },
  // An enemy wizard, who casts from a free seat as a player does (rivals.ts); only a fight that is made with one has him.
  { id: 'rival', name: 'Enemy wizard', question: 'What have you not used on him yet?', radius: 0.45, hp: 220, speed: 4, attack: ATTACK.none, reach: 8, windup: 1, cooldown: 1, damage: 0, knockback: 0, staged: true },
];

export const ARCH = { none: 0, swarmer: 1, brute: 2, shieldbearer: 3, caster: 4, grabber: 5, imp: 6, bramble: 7, straw: 8, vine: 9, soldier: 10, drum: 11, hung: 12, sergeant: 13, heap: 14, thorns: 15, patient: 16, guide: 17, actor: 18, crystal: 19, torchbearer: 20, bale: 21, shaman: 22, tear: 23, ring: 24, shade: 25, lamp: 26, skeleton: 27, cultist: 28, cultBruiser: 29, cultPriest: 30, necromancer: 31, deadKnight: 32, hornblower: 33, wheeler: 34, firepot: 35, drummer: 36, boltcart: 37, carrier: 38, beekeeper: 39, bees: 40, wardrum: 41, bystander: 42, chief: 43, ox: 44, rootwalker: 45, pod: 46, rootling: 47, boar: 48, greatBoar: 49, yoke: 50, yokeRoot: 51, fern: 52, stag: 53, herd: 54, wolf: 55, greyWolf: 56, door: 57, king: 58, yrsa: 59, oathKnight: 60, iceWall: 61, warlord: 62, reader: 63, bucketer: 64, pupil: 68, vidar: 69, landlord: 70, highwayman: 71, pike: 72, sunpriest: 65, mirror: 66, runaway: 67, deadDrummer: 73, bellTroll: 74, bellCook: 75, bellGate: 76, bellLeg: 77, bellLink: 78, bellLid: 79,
  oathSword: 80, oathSpear: 81, oathShield: 82, follower: 83, tallShade: 84, crossbow: 85, roper: 86, doorwoman: 87, fencer: 88, captain: 89, rival: 90,
} as const;
/** The practice drum's brass, its straw, the sergeant, the road's thorns, the battery's crystal, the burning yard's straw, a portal's tears, the armillary's ring and the shadow town's lamps (drum.ts, bout.ts, road.ts, battery-waves.ts, yard-fire.ts, enemy-magic.ts, court-ring.ts, trip.ts): no part of any fight. */
/** A thing that stands about among the enemies and isn't one of them to be beaten: a dark lamp, a war drum, the yoke with its roots and ferns, the wagon's ice, a door, a mirror. */
export const standsBy = (arch: number): boolean => arch === ARCH.lamp || arch === ARCH.wardrum || arch === ARCH.yoke || arch === ARCH.yokeRoot || arch === ARCH.fern || arch === ARCH.iceWall || arch === ARCH.door || arch === ARCH.mirror || arch === ARCH.bellGate || arch === ARCH.bellLeg || arch === ARCH.bellLink;

export const drillBody = (arch: number): boolean => arch === ARCH.drum || arch === ARCH.hung || arch === ARCH.sergeant || arch === ARCH.thorns || arch === ARCH.crystal || arch === ARCH.bale || arch === ARCH.tear || arch === ARCH.ring || arch === ARCH.lamp;

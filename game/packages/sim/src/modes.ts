/**
 * The modes (mode.ts) and which room runs which. Each hook is a small wrapper rather than the function itself, so
 * the import cycles between the modes and world.ts never matter at load time: nothing here is read until a world steps.
 *
 * The room → mode table is the scenario registry's stand-in until rooms say their mode themselves (the campaign's
 * chapters will).
 */
import { openingReached } from './opening-reached';
import { atGate, guardMinds, guardPost, newGuard, shieldStops } from './battery-guard';
import { BODY, CAMPAIGN, CASTING, PERKS, RUNES, WELL } from './config';
import { len } from './geom';
import { markerOf } from './room';
import { WALL } from './compile';
import { EL, N_EL } from './elements';
import { tickWaves } from './waves';
import { survivePress, tickSurvive } from './survive';
import { atan2Turns } from './trig';
import { BATTERY, batteryPress, driveButtons, driveSpray, driveTarget, driving, hasBattery, siteOf } from './battery';
import { BATTERY_CHECKPOINTS, BWAVES, batteryReached, batteryStandoff, footStandoff, atRest, crystalHolds, holdSpot, laneTarget, tickBatteryWaves } from './battery-waves';
import { raidLoot, raidRun } from './battery-glass';
import { ARCH, ARCHETYPES, ATTACK } from './archetypes';
import { courtLeaveTo } from './court';
import { boutPresence, boutPress, newBout } from './bout';
import { layLesson, sergeantStruck, tickLesson } from './yard-lesson';
import { hasRoad, lateRoad, newRoad, tickRoad } from './road';
import { withTalk } from './talk';
import { withDockWorker } from './dock-worker';
import { withCourtChase } from './court-chase';
import { withHarborFolk } from './harbor-folk';
import { withMainGate } from './main-gate';
import { withYardFire } from './yard-fire';
import { withGarden } from './garden';
import { withGateFight } from './gate-fight';
import { withGuide } from './guide';
import { withTeach } from './teaching';
import { withDrill } from './yard-gate';
import { drumSlack, drumStruck, layDrum, newDrum, tickDrum } from './drum';
import { lateOrderly, tickOrderly } from './orderly';
import { withBasin } from './basin';
import { archerRest, flamePress, layFlame, lineGuardMinds, lineGuardPost, guardSits, isLineGuard, newFlame, withFlame, stamperFace, stamperSpot, tickFlame } from './flame';
import {
  INFIRMARY_CHECKPOINTS, atInfirmary, forgetBody, hasInfirmary, inInfirmary, infirmaryLeaveTo, infirmaryReached, lateInfirmary, newInfirmary, tickInfirmary,
} from './infirmary';
import { campPost, sleeperOf, sleeperStays, crowdGives, springReaches } from './camp';
import { isPatient, patientDown, patientPost, patientStruck, tickPatients } from './patients';
import { tickWayside, wayfarerOf, wayfarerPost, wayfarerStays, wayfarerStruck } from './wayside';
import { ambushAt, hasAmbush, inAmbush, isLawnSoldier, lateAmbush, newAmbush, soldierFallen, soldierMinds, soldierPasses, soldierPost, tickAmbush } from './ambush';
import { withHarbor } from './harbor';
import { withEnemyMagic } from './enemy-magic';
import { withCourtFight } from './court-fight';
import { withCourtRing } from './court-ring';
import { withDay } from './day';
import { withHome } from './homecoming';
import { withQuarry } from './quarry';
import { withWagons } from './wagons';
import { withBend } from './bend';
import { withRunners } from './runners';
import { ICE_MODE } from './ice';
import { PORTALS_MODE } from './portals';
import { FOES_MODE } from './foes';
import { BARROW_MODE } from './barrow';
import { LOBBY_MODE } from './lobby';
import { FURROW_MODE } from './furrow';
import { STAG_MODE } from './stones-room';
import { LAKE_MODE } from './lake-room';
import { SLEDGE_MODE } from './sledge-room';
import { CLASS_MODE } from './class-room';
import { PIT_MODE } from './pit-room';
import { OATH_MODE } from './oath';
import { BELL_MODE } from './bell-room';
import { CHALLENGE_MODE } from './challenge';
import { LENGTHS_MODE } from './lengths';
import { ROAD_MODE, TRIP_MODE } from './trip';
import { WILDS_MODE } from './wilds';
import { ROUTE, grantEverything, grantRoute } from './route';
import { YARD_CHECKPOINTS, lateYard, newYard, sparRest, sparStandoff, sparTarget, tickYard, yardReached } from './yard';
import type { Checkpoint, EnemyRules, Mode, ModeId, Possession, WorldOpts } from './mode';
import {
  KIND, MAX_BODIES, MAX_SEATS, N_PU, PHASE_ENC, PU, TEAM, TERRAIN, alive, infused, newRun, newSinks, spawnBody, unlock, type Battery, type Room, type World,
} from './world';

const dummies = (w: World, opts: WorldOpts) => {
  if (opts.dummies !== false) for (const [x, y] of w.def.dummies) spawnBody(w, -1, KIND.dummy, TEAM.enemies, x, y, BODY.dummyHp, BODY.dummyRadius);
};
/** The encounter waits in its lull, wave 1 next. */
const lull = (w: World) => { w.enc.state[0] = PHASE_ENC.lull; w.enc.state[1] = 1; w.enc.state[2] = 0; };

/** The Sanctum, the Terraces and the practice ground: free play with dummies; waves only when the dev panel starts one. */
const SANDBOX: Mode = {
  id: 'sandbox',
  shaping: true,
  setup: (w, opts) => dummies(w, opts),
  director: (w) => tickWaves(w),
};

/** Survive: a run of waves, power-ups at the altars between them (survive.ts). */
const SURVIVE: Mode = {
  id: 'survive',
  shaping: true,
  navRoom: true,
  state: (w) => { w.run = newRun(); },
  setup: (w) => lull(w),
  press: (w, inputs) => { survivePress(w, inputs); },
  director: (w) => tickSurvive(w),
  runeMax: (w, i, id) => (id === EL.sigil ? CASTING.surviveBindings : RUNES.surviveStart) + w.run!.maxBonus[i * N_EL + id - 1],
  regen: (w, i) => {
    const k = i >= 0 && i < MAX_SEATS ? w.run!.stacks[i * N_PU + PU.wellspring] : 0;
    return k ? RUNES.regen * (1 + PERKS.wellspring * k) : undefined;
  },
  pools: (w) => [w.run!],
};

/** Fire-only fixtures share their controls. The opening overrides the wall mount’s half-ring. */
const DEFENCES: Possession = {
  of: (w, i) => w.battery!.drive[i],
  buttons: driveButtons,
  face: (w, i) => driveSpray(w, i).face,
  target: driveTarget,
  spray: driveSpray,
  splash: BATTERY.splash,
  ring: BATTERY.ringRadius,
  perRune: BATTERY.perRune,
};

/** One lane per defence: harmless, they batter its wall until someone's there; archers stand off past the flamethrower. */
const LANES: EnemyRules = {
  holdAt: (w, i) => {
    if (!w.battery || w.battery.lane[i] < 0) return undefined;
    const lt = laneTarget(w, i);
    return lt < 0 || ARCHETYPES[w.bodies.arch[i]].attack !== ATTACK.bolt ? holdSpot(w, i, lt) : undefined;
  },
  holdFace: (w, i) => {
    const t = laneTarget(w, i), b = w.bodies;
    return t >= 0 && siteOf(w.def).lotus ? atan2Turns(b.y[t] - b.y[i], b.x[t] - b.x[i]) : 0.25;
  },
  target: laneTarget,
  standoff: (w, i, t) => (driving(w, t) ? batteryStandoff(w, i, t) : footStandoff(w, i, t)),
  shotRange: () => BWAVES.archerStandoff + 1.5,
};

const newBattery = (): Battery => ({
  drive: new Int8Array(MAX_SEATS).fill(-1), homeX: new Float64Array(MAX_SEATS), homeY: new Float64Array(MAX_SEATS), spent: new Float64Array(MAX_SEATS),
  lane: new Int8Array(MAX_BODIES).fill(-1), flow: new Float64Array([1]), wellT: new Int32Array(3), mend: new Int32Array(3),
  outT: new Int32Array(1), raid: new Uint8Array(MAX_BODIES),
  post: new Uint8Array(MAX_BODIES), guard: newGuard(), ...newSinks(),
});

/** The battery: drive a defence from its possession circle, the well that feeds them (battery.ts, battery-waves.ts). */
const BATTERY_MODE: Mode = {
  id: 'battery',
  campaign: true,
  possession: DEFENCES,
  enemies: LANES,
  state: (w) => { w.battery = newBattery(); },
  setup: (w, opts) => { dummies(w, opts); raiseDefenceLine(w); },
  press: (w, inputs) => { batteryPress(w, inputs); },
  director: (w) => tickBatteryWaves(w),
  sheltered: atRest,
  unhurt: crystalHolds,
  // a defence's pool is Fire only; your own is the Life you brought from the infirmary, and once the well has infused
  // you, a little Fire too
  runeMax: (w, i, id) => (w.battery!.drive[i] >= 0 ? (id === EL.fire ? RUNES.max.fire : 0)
    : id === EL.life ? CAMPAIGN.life : id === EL.fire && infused(w) ? WELL.own : 0),
  // a defence's pool fills as fast as the well still gives; your own as slowly as the campaign's early going
  regen: (w, i) => (i < 0 || i >= MAX_SEATS ? undefined : w.battery!.drive[i] >= 0 ? CAMPAIGN.guns * w.battery!.flow[0] : CAMPAIGN.regen),
  wizardHp: () => BODY.wizardHp * CAMPAIGN.hardy,
  pools: (w) => [w.battery!],
  onSpawn: (w, i) => { w.battery!.lane[i] = -1; w.battery!.raid[i] = w.battery!.post[i] = 0; }, // no lane until the battery sends it at a defence
  checkpoints: BATTERY_CHECKPOINTS,
  reached: batteryReached,
};

/** The yard's sparring soldiers: who they spar, and where they wait and shoot from. */
const SPARRING: EnemyRules = { restAt: sparRest, target: sparTarget, standoff: sparStandoff, shotRange: () => 24 };

/**
 * The drill yard: the opening's crash course, stations along a path (yard.ts). A campaign area: you come with Sigil
 * and no element (route.ts), and the last station is conjuring the plain blade.
 */
const YARD_MODE: Mode = {
  id: 'yard',
  campaign: true,
  enemies: SPARRING,
  state: (w) => { w.yard = newYard(); unlock(w, EL.sigil, ROUTE.sigil); },
  setup: () => {},
  director: (w) => tickYard(w),
  late: (w) => lateYard(w),
  pools: (w) => [w.yard!],
  onSpawn: (w, i) => { w.yard!.tag[i] = 0; },
  checkpoints: YARD_CHECKPOINTS,
  reached: yardReached,
};

/**
 * The practice drum (drum.ts) and the sergeant's lesson at it (yard-lesson.ts): the opening's rules (Sigil's weapon
 * casts only) on the practice ground, played through once and then over again. The opening has the same in its guards'
 * yard (withDrill). why: code/2026-12-22-four-steps-in-the-yard
 */
const DRUM_MODE: Mode = {
  id: 'drum',
  campaign: true,
  state: (w) => { w.drum = newDrum(); w.bout = newBout(); unlock(w, EL.sigil, ROUTE.sigil); },
  setup: (w) => { layDrum(w); layLesson(w); },
  press: boutPress,
  director: (w) => { boutPresence(w); tickLesson(w); tickDrum(w); tickOrderly(w); },
  late: (w) => lateOrderly(w),
  slack: drumSlack,
  struck: (w, src, t, o) => sergeantStruck(w, src, t) ?? drumStruck(w, src, t, o),
  pools: (w) => [w.drum!, w.bout!],
};

/** Guarding a flame at the ward line, in grey (flame.ts): Sigil, Life and Fire, and Shield from the well. */
const FLAME_MODE: Mode = {
  id: 'flame',
  campaign: true,
  state: (w) => { w.flame = newFlame(); unlock(w, EL.sigil, ROUTE.sigil); },
  setup: (w) => layFlame(w),
  press: flamePress,
  director: (w) => tickFlame(w),
  // a blade does nothing to a heap: only a spell carrying Fire reaches it
  struck: (w, _src, t) => (w.bodies.kind[t] === KIND.enemy && w.bodies.arch[t] === ARCH.heap ? 'skip' : undefined),
  enemies: {
    holdAt: stamperSpot,
    holdFace: stamperFace,
    restAt: archerRest,
    allyPost: lineGuardPost,
    allyMinds: lineGuardMinds,
  },
  spares: isLineGuard,
  unhurt: guardSits,
  pools: (w) => [w.flame!],
  onSpawn: (w, i) => { w.flame!.tag[i] = 0; },
};

/** The courtyard: the academy's central court and the opening's hub; for now only its gates out (court.ts). */
const COURT_MODE: Mode = {
  id: 'court',
  campaign: true,
  setup: () => {},
  director: () => {},
  runeMax: () => 0,
  leaveTo: courtLeaveTo,
};

/**
 * The infirmary: outside the main gate on the battery road (infirmary.ts). You come with no runes; cutting the well
 * free gives the party Life (its pools: no runeMax here, so the party's decide), and it carries on to the battery.
 */
const INFIRMARY_MODE: Mode = {
  id: 'infirmary',
  campaign: true,
  state: (w) => { w.inf = newInfirmary(); },
  setup: () => {},
  director: (w) => { tickInfirmary(w); tickPatients(w); },
  enemies: { allyPost: (w, i) => patientPost(w, i) ?? campPost(w, i) },
  struck: patientStruck,
  spares: (w, i) => isPatient(w, i) || sleeperOf(w, i) >= 0,
  planted: (w, i) => patientDown(w, i) || sleeperStays(w, i),
  givesWay: crowdGives,
  zoneReaches: springReaches,
  late: (w) => lateInfirmary(w),
  regen: (w, i) => (i >= 0 && i < MAX_SEATS ? CAMPAIGN.regen : undefined),
  wizardHp: () => BODY.wizardHp * CAMPAIGN.hardy,
  pools: (w) => [w.inf!],
  onSpawn: forgetBody,
  leaveTo: infirmaryLeaveTo,
  checkpoints: INFIRMARY_CHECKPOINTS,
  reached: infirmaryReached,
};

/** Has the battery's lesson begun (its runner started: battery-waves.ts)? */
const batteryOn = (w: World): boolean => !!w.battery && w.enc.state[0] !== 0;

/** Is a wizard near enough the battery's well to begin its lesson (BATTERY.arriveReach)? The first to arrive starts it. */
function atBattery(w: World): boolean {
  const well = w.battery && siteOf(w.def).well;
  if (!well) return false;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (w.seats.active[i] && alive(w, i) && len(w.bodies.x[i] - well[0], w.bodies.y[i] - well[1]) < BATTERY.arriveReach) return true;
  }
  return false;
}

/** The party at a place's own starts in the opening (`<place>--start-<n>`), then that place's checkpoint if it has one. */
function toPlace(w: World, place: string, then?: Checkpoint): void {
  for (let i = 0; i < MAX_SEATS; i++) {
    const m = markerOf(w.def, `${place}--start-${i}`);
    if (!w.seats.active[i] || !m) continue;
    w.bodies.x[i] = m.x; w.bodies.y[i] = m.y;
  }
  then?.apply(w);
}

/** The battery's south gate, then its checkpoint: the later ones start beyond the breach, with no shatter to replay. */
function toBattery(w: World, then?: Checkpoint): void {
  toPlace(w, 'battery', then);
  if (then && w.walls.owner[0] === TERRAIN && w.walls.type[0] === WALL.barrier) w.walls.type[0] = WALL.none;
}

/** Past the infirmary on the route: the battery's checkpoints start with the Life its well gives. */
function toBatteryOnRoute(w: World, then?: Checkpoint): void {
  grantRoute(w, EL.life, ROUTE.life);
  toBattery(w, then);
}

/**
 * The opening as one world (tools/kit/compose.py), on the campaign's route: your pools are the party's (route.ts), and
 * the places' lessons run where they stand. The battery's lesson waits until a wizard comes up to the well, then runs as
 * in its own room: the defences, their lanes and the well's failing come from the battery's markers (battery.ts siteOf),
 * and stepping away from a defence gives your own pools back full. The checkpoint `freeplay` unlocks everything, for
 * testing. The infirmary's lesson is added by withInfirmary, the drill in the guards' yard by withDrill (yard-gate.ts).
 * why: code/2026-12-15-battery-in-the-one-world, code/2026-12-26-no-sigil-flag
 */
const OPENING_MODE: Mode = {
  id: 'opening',
  campaign: true,
  possession: { ...DEFENCES, open: BATTERY.lotus, refill: true },
  enemies: {
    ...LANES,
    // the raiders by the west gate: at the crates, then running (battery-glass.ts)
    holdAt: (w, i) => raidLoot(w, i) ?? LANES.holdAt!(w, i),
    restAt: raidRun,
    // the sergeant's people hold the south gate (battery-guard.ts)
    allyPost: guardPost,
    allyMinds: guardMinds,
    shotRange: (w, i) => (w.battery && w.battery.lane[i] >= 0 ? BWAVES.archerStandoff + 1.5 : undefined),
  },
  state: (w) => {
    if (hasBattery(w.def)) w.battery = newBattery();
    unlock(w, EL.sigil, ROUTE.sigil);
  },
  setup: (w, opts) => { dummies(w, opts); if (w.battery) raiseDefenceLine(w); },
  press: (w, inputs) => { if (w.battery) { batteryPress(w, inputs); } },
  director: (w) => {
    // the battery's lesson, once someone has come up to it (the encounter is the battery's here: no dev waves)
    if (batteryOn(w) || atBattery(w)) tickBatteryWaves(w);
  },
  late: (w) => {
    // The lotus base blocks walking. Spells and the mounted driver use its centre.
    if (!w.battery) return;
    const b = w.bodies;
    for (let i = 0; i < MAX_SEATS; i++) {
      if (!w.seats.active[i] || driving(w, i)) continue;
      for (const [x, y] of siteOf(w.def).towers) {
        const dx = b.x[i] - x, dy = b.y[i] - y, d = len(dx, dy), edge = BATTERY.baseRadius + b.r[i];
        if (d >= edge) continue;
        b.x[i] = x + (d ? dx / d : 0) * edge;
        b.y[i] = y + (d ? dy / d : 1) * edge;
      }
    }
  },
  sheltered: atRest,
  unhurt: crystalHolds,
  spares: atGate,
  blocks: shieldStops,
  // a defence's pool is Fire only, filling as fast as the well still gives; your own are the party's
  runeMax: (w, i, id) => (w.battery && w.battery.drive[i] >= 0 ? (id === EL.fire ? RUNES.max.fire : 0) : w.party!.pools[id - 1]),
  regen: (w, i) => (w.battery && i >= 0 && i < MAX_SEATS && w.battery.drive[i] >= 0 ? CAMPAIGN.guns * w.battery.flow[0] : CAMPAIGN.openingRegen),
  pools: (w) => (w.battery ? [w.battery] : []),
  onSpawn: (w, i) => { if (w.battery) { w.battery.lane[i] = -1; w.battery.raid[i] = w.battery.post[i] = 0; } },
  reached: openingReached,
  checkpoints: [
    { id: 'start', name: 'The start court', apply: () => {} },
    { id: 'courtyard', name: 'The courtyard', apply: (w) => toPlace(w, 'court') },
    { id: 'yard', name: 'The drill yard', apply: () => {} }, // withDrill moves the party there
    { id: 'infirmary', name: 'The infirmary', apply: (w) => toPlace(w, 'infirmary') },
    { id: 'battery', name: 'The battery: arriving at its south gate', apply: (w) => toBatteryOnRoute(w) },
    ...BATTERY_CHECKPOINTS.slice(1).map((c): Checkpoint => ({ id: `battery-${c.id}`, name: `The battery: ${c.name.toLowerCase()}`, apply: (w) => toBatteryOnRoute(w, c) })),
    { id: 'freeplay', name: 'Free play: everything unlocked', apply: grantEverything },
  ],
};

/**
 * A world with the infirmary among its places: its knots are laid once a wizard comes near its well, its thorns and
 * the freeing run as in its own room, and its checkpoints follow the walk there. Regen, hp and pools stay the world's.
 * why: code/2026-12-21-infirmary-in-the-one-world
 */
function withInfirmary(m: Mode): Mode {
  const [, ...after] = INFIRMARY_CHECKPOINTS, list = m.checkpoints ?? [], at = list.findIndex((c) => c.id === 'infirmary') + 1;
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (hasInfirmary(w.def)) w.inf = newInfirmary(); },
    director: (w) => { if (atInfirmary(w)) tickInfirmary(w); if (w.inf) { tickPatients(w); tickWayside(w); } m.director(w); },
    enemies: { ...m.enemies, allyPost: (w, i) => patientPost(w, i) ?? campPost(w, i) ?? wayfarerPost(w, i) ?? m.enemies?.allyPost?.(w, i) },
    struck: (w, src, t, o) => patientStruck(w, src, t, o) ?? wayfarerStruck(w, src, t, o) ?? m.struck?.(w, src, t, o),
    spares: (w, i) => isPatient(w, i) || sleeperOf(w, i) >= 0 || wayfarerOf(w, i) >= 0 || (m.spares?.(w, i) ?? false),
    planted: (w, i) => patientDown(w, i) || sleeperStays(w, i) || wayfarerStays(w, i) || (m.planted?.(w, i) ?? false),
    givesWay: (w, i) => crowdGives(w, i) || (m.givesWay?.(w, i) ?? false),
    zoneReaches: (w, z, i) => springReaches(w, z, i) || (m.zoneReaches?.(w, z, i) ?? false),
    late: (w) => { m.late?.(w); if (w.inf) lateInfirmary(w); },
    sheltered: (w, i) => (m.sheltered?.(w, i) ?? false) || inInfirmary(w, i),
    onSpawn: (w, i) => { m.onSpawn?.(w, i); if (w.inf) forgetBody(w, i); },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.inf ? [w.inf] : [])],
    checkpoints: [
      ...list.slice(0, at),
      ...after.map((c): Checkpoint => ({ id: `infirmary-${c.id}`, name: `The infirmary: ${c.name.toLowerCase()}`, apply: (w) => toPlace(w, 'infirmary', c) })),
      ...list.slice(at),
    ],
  };
}

/** The party on the ramp up to walk B's lawn, with the Life the infirmary gives, a few steps before the ambush shows. */
function toAmbush(w: World): void {
  grantRoute(w, EL.life, ROUTE.life);
  if (!hasAmbush(w.def)) return;
  const [x, y] = ambushAt(w.def);
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) { w.bodies.x[i] = x + 13 + (i & 1) * 1.6; w.bodies.y[i] = y + 33 + (i >> 1) * 1.6; }
}

/** A world with things on the way to cut (road.ts): each group is laid as a wizard comes near, its thorns scratch. */
function withRoad(m: Mode): Mode {
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (hasRoad(w.def)) w.road = newRoad(); },
    director: (w) => { if (w.road) tickRoad(w); m.director(w); },
    late: (w) => { m.late?.(w); if (w.road) lateRoad(w); },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.road ? [w.road] : [])],
  };
}

/** A world with walk B's ambush in it (ambush.ts): it runs beside the places' lessons, and its checkpoint comes before the battery's. */
function withAmbush(m: Mode): Mode {
  const list = m.checkpoints ?? [], at = list.findIndex((c) => c.id === 'battery');
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (hasAmbush(w.def)) w.ambush = newAmbush(); },
    director: (w) => { if (w.ambush) tickAmbush(w); m.director(w); },
    late: (w) => { m.late?.(w); if (w.ambush) lateAmbush(w); },
    enemies: {
      ...m.enemies,
      allyPost: (w, i) => (w.ambush ? soldierPost(w, i) : undefined) ?? m.enemies?.allyPost?.(w, i),
      allyMinds: (w, i, t) => (isLawnSoldier(w, i) ? soldierMinds(w, i, t) : m.enemies?.allyMinds?.(w, i, t) ?? true),
    },
    spares: (w, i) => isLawnSoldier(w, i) || (m.spares?.(w, i) ?? false),
    unhurt: (w, i) => (isLawnSoldier(w, i) && soldierFallen(w)) || (m.unhurt?.(w, i) ?? false),
    passes: (w, i) => (!!w.ambush && soldierPasses(w, i)) || (m.passes?.(w, i) ?? false),
    sheltered: (w, i) => (m.sheltered?.(w, i) ?? false) || inAmbush(w, i),
    onSpawn: (w, i) => { m.onSpawn?.(w, i); if (w.ambush) w.ambush.tag[i] = 0; },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.ambush ? [w.ambush] : [])],
    checkpoints: [...list.slice(0, at), { id: 'ambush', name: 'The lawn below the battery: the ambush', apply: toAmbush }, ...list.slice(at)],
  };
}

export const MODES: Readonly<Record<ModeId, Mode>> = { sandbox: SANDBOX, survive: SURVIVE, battery: BATTERY_MODE, yard: YARD_MODE, drum: withTalk(DRUM_MODE), flame: FLAME_MODE, ice: ICE_MODE, portals: PORTALS_MODE, foes: FOES_MODE, lengths: LENGTHS_MODE, challenge: CHALLENGE_MODE, lobby: LOBBY_MODE, barrow: BARROW_MODE, furrow: FURROW_MODE, stag: STAG_MODE, lake: LAKE_MODE, sledge: SLEDGE_MODE, class: CLASS_MODE, pit: PIT_MODE, oath: OATH_MODE, bell: BELL_MODE, wilds: WILDS_MODE, trip: TRIP_MODE, road: ROAD_MODE, court: COURT_MODE, infirmary: INFIRMARY_MODE, opening: withDay(withTalk(withHome(withRunners(withCourtFight(withCourtRing(withEnemyMagic(withBend(withWagons(withQuarry(withDockWorker(withHarbor(withCourtChase(withHarborFolk(withMainGate(withYardFire(withBasin(withFlame(withGarden(withGateFight(withGuide(withTeach(withDrill(withAmbush(withRoad(withInfirmary(OPENING_MODE)))))))))))))))))))))))))) };

const ROOM_MODE: Readonly<Record<Room, ModeId>> = {
  sanctum: 'sandbox', terraces: 'sandbox', survive: 'survive', battery: 'battery', yard: 'yard', drum: 'drum', flame: 'flame', ice: 'ice', portals: 'portals', foes: 'foes', lengths: 'lengths', challenge: 'challenge', lobby: 'lobby', barrow: 'barrow', furrow: 'furrow', stag: 'stag', lake: 'lake', sledge: 'sledge', class: 'class', pit: 'pit', oath: 'oath', bell: 'bell', wilds: 'wilds', trip: 'trip', trip2: 'road', trip3: 'road', trip4: 'road', trip5: 'road', trip6: 'road', crossing: 'survive', court: 'court', infirmary: 'infirmary', practice: 'sandbox', buildings: 'sandbox', district: 'sandbox', opening: 'opening',
};

/** (A room the build doesn't know is a dealt land: a road.) */
export const modeOf = (room: Room): Mode => MODES[ROOM_MODE[room] ?? 'road'];

/** Slot zero belongs to the academy until the breach. The standalone gate uses a burning curtain. */
function raiseDefenceLine(w: World): void {
  const wl = w.walls, k = 0, { gate, wallY } = siteOf(w.def);
  wl.type[k] = siteOf(w.def).lotus ? WALL.barrier : WALL.curtain; wl.owner[k] = TERRAIN;
  wl.x1[k] = gate[0]; wl.y1[k] = wallY; wl.x2[k] = gate[1]; wl.y2[k] = wallY;
  wl.hp[k] = wl.maxHp[k] = 100; wl.charge[k] = 0;
  wl.els[k * N_EL + EL.shield - 1] = 1;
  if (wl.type[k] === WALL.curtain) wl.els[k * N_EL + EL.fire - 1] = 2;
}

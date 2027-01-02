/**
 * The sound's pure logic: the variation layer, the synth, the recipes, and above all the director's
 * rollback safety, with a fake sink and real RollbackSessions. Nobody can hear a test, so these check
 * what can be checked without ears; `npm run check:sound` renders the real thing offline in Chrome.
 */
import { describe, expect, test } from 'vitest';
import { composeRodFills, composeRodsDark, composePike, composeBedDrops, composeCrossbowReload, composeLane, composeWaterWalls, composeArmTurns, composeArmStops, composeChurchBell, composeLordWave, composeLakeFloods, composeArmTorn, composeLord, composeLordSits, composeBubbles, composeOxBell, composeBellRags, composeChainKnock, composeFarKnocks, composeGoats, composeQuilt, composeSupperPot, composeWatchmanFalls, composeCookDrops, composeCookSwings, composeKing, composeLids, composeStew, composeTower, composeTroll, composeMirror, composeSunMark, composeSunFalls, composeSunBlind, composeLidCloses, composeSunHeld, composePitFire, composeSchoolBell, composeGlassDome, composeChalkLands, composeArcaneGathers, composeArcaneLetsGo, composeHillSlides, composeStaffBreaks, composeStagStrikes, composePoleDrops, composeForksStamp, composeOxStep, composeFenceBreaks, composeBoarCrash, composeWolfHowl, composeDeer, composeDoor, composeForks, composeRing, composeDoorsWalk, composeHandsUp, composeWarWagon, composeGateRammed, composeIceWall, composeBucketFreezes, composeRamSwing, composeHauled, composeIceMelts, composeShieldsMarch, composeAntlersFall, composeChair, composeHamLands, composePod, composeRoot, composeYokeBreaks, composeGraveWave, composeMoment, composeSledge, composeSledgeDrag, composeCaptive, composeDeadFall, composeLeap, composeThorns, composeSeal, composeStoneDoors, composeCoffer, composeFolk, composeDrumBeat, composeLand, composeWork, composeShore, composeBrook, composeFall, composeIdle, composeTroughDrip, composeLampOn, composeIceBody, composeLampCatch, composeShadesCome, composeDeadRise, composeRelief, composeDrumBreak, composePotBurst, composeReload, composeBoltLands, composeWheelBlock, composeShieldKnock, composeShieldBreaks, composeRockStops, composeSting, composeBeesGone, composeBees, composeCampMade, composeFireLit, composeFireOut, composeCampFire, composeSit, composeRise, composeCook, composeBellsSet, composeBellsRing, composeSnareSet, composeSnareSnap, composeTrapTaken, composeCoins, composeBuy, composeHorse, composeWagonCreaks } from '../src/audio/recipes';
import { ELEMENTS, ELEMENT_NAMES, ENEMY_KINDS, INTERACTIONS, SHAPE_NAMES, UI_SOUNDS, WEAPON_MOVES, clipsOf, composeCharge, composeArrow, composeVineBreak, composeVineHit, composeAuraLoop, composeCaster, composeCry, composeCrystalFlash, composeDoorsShut, composeGateOpen, composeLampOut, composePaneBurst, composePaneHit, composePaneUp, composeRingClang, composeSoldiers, composeWave, composeDeath, composeDismiss, composeDowned, composeBench, composeDry, composeElement, composeFlight, composeFootstep, composeHit, composeImpact, composeMissileLand, composeInteraction, composeMove, composeQueue, composeRain, composeRainStop, composeCheer, composeCheerAfter, composeEvening, composeFloeGrind, composeFloeSinks, composeRoadOpens, composeRockBreak, composeShape, composeSpell, composeStop, composeSpring, composeSteamCloud, composeStrike, composeSustain, composeTelegraph, composeUi, composeBurning, composeFloorFire, composeSparkField, composeBlink, composeBlocked, composeChargeFull, composeHeal, composeHorn, composeStinger, composeBindingBack, composeSigilBlocked, composeShieldBlocked, composeConcLow, composeDispel, composeCoatSpent, composeChargeBurst, composeBoil, composeHammerRise, composeHammerBlow, composeBoltWarning, composeBolt, composeCrystalWild, composeCrystalFalter, composeWagonHeave, composeWagonRoll, composeWagonCrash, composeRingGrind, composeRingLand, composePortalRip, composePortalSnap, composeLetterLift, composeLetterOpen, composeLanternHome, runesOf, shapeOf, type ElementName, type Plan, type SpellSound } from '../src/audio/recipes';
import { composeBlow } from '../src/audio/blows';
import { NEW_ARM_SOUNDS } from '../src/audio/vary';
import { CRIES } from '../src/audio/enemy-voices';
import { LIFE_STUDIES, lifeStudy } from '../src/audio/life-studies';
import { BANK } from '../src/audio/bank.gen';
import { BUILT_IN_KITS, FIRE_KIT, useKit, layersOf, type Kit } from '../src/audio/kits';
import { LAB_ONLY, SYNTH_IDS, SYNTH_LOOPS, renderSynth } from '../src/audio/synth';
import { Crowd, MIX, TIER, toDrop, type Tier } from '../src/audio/mix';
import { ENVS, LOOP_GRACE, Limiter, LoopTable, OPEN_HZ, envOfRoom, impulse, occlusion, pick, placeOf, runeMod, seeded, wallsBetween, type EnvName, type Listener, type WallSet } from '../src/audio/variation';
import { SoundDirector, type SoundSink } from '../src/audio/director';
import { FireEar } from '../src/audio/fires';
import { AI, ARCH, EL, EV, HIT_KIND, NO_INPUT, PHASE, createWorld, devRefillRunes, devWavesFromStart, douseBlazes, floorDisc, kindle, loadRoom, looseArrow, spawnEnemy, step, type SimEvent, type World } from '@wizard-sim/sim';
import { LoopbackHub, RollbackSession } from '@wizard-sim/net';
import { demoInput, parseDemo } from '../src/demo';

const ear: Listener = { cx: 0, cy: 0, halfW: 20, earX: 0, earY: 0 };

class FakeSink implements SoundSink {
  mute(): void {}
  ready = true;
  plays: Plan[] = [];
  live = new Map<string, Plan>();
  started: string[] = [];
  stopped: string[] = [];
  doubled: string[] = [];
  env: EnvName | null = null;
  heard: { name: string; gain: number; tier: Tier }[] = [];
  dips = 0;
  play(plan: Plan, _p?: unknown, gain = 1, tier: Tier = TIER.near): void { this.plays.push(plan); this.heard.push({ name: plan.name, gain, tier }); }
  dip(): void { this.dips++; }
  loop(key: string, plan: Plan): void { if (this.live.has(key)) this.doubled.push(key); this.live.set(key, plan); this.started.push(key); }
  place(): void {}
  stop(key: string): void { this.live.delete(key); this.stopped.push(key); }
  setEnv(e: EnvName): void { this.env = e; }
  levels: ReadonlyMap<string, number> = new Map();
  ambience(l: ReadonlyMap<string, number>): void { this.levels = l; }
  count(prefix: string): number { return this.plays.filter((p) => p.name.startsWith(prefix)).length; }
}

describe('runes', () => {
  test('more runes: louder, lower, longer, heavier', () => {
    for (let n = 1; n < 5; n++) {
      const a = runeMod(n), b = runeMod(n + 1);
      expect(b.gain).toBeGreaterThan(a.gain);
      expect(b.rate).toBeLessThan(a.rate);
      expect(b.length).toBeGreaterThan(a.length);
      expect(b.weight).toBeGreaterThan(a.weight);
      expect(b.wet).toBeGreaterThan(a.wet);
    }
    expect(runeMod(1).weight).toBe(0);
    expect(runeMod(9)).toEqual(runeMod(5));
  });
});

describe('rooms', () => {
  test('each profile has an impulse response of its own, and caves ring longest', () => {
    const energy = (e: EnvName) => impulse(e, 8000)[0].reduce((a, v) => a + v * v, 0);
    expect(impulse('cave', 8000)[0].length).toBeGreaterThan(impulse('hall', 8000)[0].length);
    expect(impulse('hall', 8000)[0].length).toBeGreaterThan(impulse('outdoor', 8000)[0].length);
    expect(energy('cave')).toBeGreaterThan(energy('outdoor'));
    expect(ENVS.cave.send).toBeGreaterThan(ENVS.outdoor.send);
    for (const e of ['hall', 'cave', 'outdoor'] as const) for (const c of impulse(e, 8000)) expect(c.every(Number.isFinite)).toBe(true);
  });
  test('rooms map to profiles, and an unknown room is a hall', () => {
    expect(envOfRoom('survive')).toBe('outdoor');
    expect(envOfRoom('opening')).toBe('outdoor');
    expect(envOfRoom('Battery')).toBe('outdoor');
    expect(envOfRoom('no-such-room')).toBe('hall');
  });
});

describe('where a sound is', () => {
  const walls: WallSet = { type: [1, 0, 2], x1: [5, 9, 12], y1: [-5, -5, -5], x2: [5, 9, 12], y2: [5, 5, 5] };

  test('a wall on the line counts; one that is off the line or gone does not', () => {
    expect(wallsBetween(walls, 0, 0, 8, 0)).toBe(1); // through the rock
    expect(wallsBetween(walls, 0, 0, 3, 0)).toBe(0); // in front of it
    expect(wallsBetween(walls, 0, 8, 8, 8)).toBe(0); // past its end
    expect(wallsBetween(walls, 0, 0, 10, 0)).toBe(1); // the slot with type 0 is an empty one
    expect(wallsBetween(walls, 0, 0, 14, 0)).toBeCloseTo(1.4); // rock, and a barrier that only dulls
    expect(wallsBetween(null, 0, 0, 8, 0)).toBe(0);
  });
  test('behind a wall is quieter and duller, and two walls more so', () => {
    const open = occlusion(0), one = occlusion(1), two = occlusion(2);
    expect(open.lowpass).toBe(OPEN_HZ);
    expect(one.gain).toBeLessThan(open.gain);
    expect(one.lowpass).toBeLessThan(2000);
    expect(two.gain).toBeLessThan(one.gain);
    expect(two.lowpass).toBeLessThan(one.lowpass);
    const behind = placeOf(8, 0, ear, walls), clear = placeOf(8, 0, ear, null);
    expect(behind.gain).toBeLessThan(clear.gain);
    expect(behind.lowpass).toBeLessThan(clear.lowpass);
  });
  test('pan follows the screen, and far away is quieter', () => {
    expect(placeOf(-15, 0, ear, null).pan).toBeLessThan(0);
    expect(placeOf(15, 0, ear, null).pan).toBeGreaterThan(0);
    expect(Math.abs(placeOf(0, 5, ear, null).pan)).toBe(0);
    expect(placeOf(40, 0, ear, null).gain).toBeLessThan(placeOf(12, 0, ear, null).gain);
    expect(placeOf(4, 0, ear, null).gain).toBe(1);
    // the camera looks elsewhere: what's beside you is as loud as ever, and so is what it shows
    const away: Listener = { ...ear, earX: 60 };
    expect(placeOf(58, 0, away, null).gain).toBe(1);
    expect(placeOf(2, 0, away, null).gain).toBe(1);
  });
  test('occlusion listens from the wizard, not the camera', () => {
    const l = { ...ear, earX: 7 }; // the wizard is already past the wall
    expect(placeOf(8, 0, l, walls).gain).toBe(1);
  });
});

describe('repeats and crowds', () => {
  test('pick never repeats the last clip', () => {
    const r = seeded(9), list = ['a', 'b', 'c'];
    let last: string | undefined;
    for (let i = 0; i < 200; i++) { const p = pick(list, r, last); expect(p).not.toBe(last); last = p; }
  });
  test('the limiter keeps a gap, a ceiling and a per-frame budget', () => {
    const l = new Limiter(3);
    l.frame();
    expect(l.admit('a', { gap: 0.05, max: 9 }, 1, 0.1)).toBeGreaterThan(0);
    expect(l.admit('a', { gap: 0.05, max: 9 }, 1.01, 0.1)).toBe(0); // too soon
    expect(l.admit('b', { gap: 0, max: 1 }, 1, 5)).toBeGreaterThan(0);
    expect(l.admit('b', { gap: 0, max: 1 }, 1.2, 5)).toBe(0); // still ringing
    expect(l.admit('c', { gap: 0, max: 9 }, 1, 0.1)).toBeGreaterThan(0);
    expect(l.admit('d', { gap: 0, max: 9 }, 1, 0.1)).toBe(0); // the frame's budget is spent
    expect(l.admit('e', { gap: 0, max: 9 }, 1, 0.1, true)).toBeGreaterThan(0); // an urgent sound isn't turned away
    l.frame();
    expect(l.admit('d', { gap: 0, max: 9 }, 1, 0.1)).toBeGreaterThan(0);
  });
  test('a crowd gets quieter, and recovers', () => {
    const l = new Limiter(99), rule = { gap: 0, max: 99 };
    const first = l.admit('h', rule, 0, 0.01);
    let g = first;
    for (let i = 1; i < 12; i++) { l.frame(); g = l.admit('h', rule, i * 0.02, 0.01); }
    expect(g).toBeLessThan(first * 0.5);
    expect(l.admit('h', rule, 10, 0.01)).toBeGreaterThan(g);
  });
});

describe('the loop table', () => {
  const want = (...ids: string[]) => new Map(ids.map((i) => [i, i]));
  test('starts once, updates after, and forgives a wobble', () => {
    const t = new LoopTable<string>();
    expect(t.sync(want('a')).start.map((s) => s.id)).toEqual(['a']);
    expect(t.sync(want('a')).start).toEqual([]);
    for (let i = 0; i < LOOP_GRACE - 1; i++) expect(t.sync(want()).stop).toEqual([]); // a prediction wobbled
    const back = t.sync(want('a'));
    expect(back.start).toEqual([]); // it never stopped, so it doesn't restart
    expect(back.update.map((s) => s.id)).toEqual(['a']);
  });
  test('stops what stays gone, and a changed id crossfades', () => {
    const t = new LoopTable<string>();
    t.sync(want('chan|beam'));
    const c = t.sync(want('chan|spray'));
    expect(c.start.map((s) => s.id)).toEqual(['chan|spray']);
    let stops: string[] = [];
    for (let i = 0; i < LOOP_GRACE; i++) stops = stops.concat(t.sync(want('chan|spray')).stop);
    expect(stops).toEqual(['chan|beam']);
    expect(t.clear()).toEqual(['chan|spray']);
    expect(t.size).toBe(0);
  });
});

describe('synth', () => {
  test.each([...SYNTH_IDS])('%s is sound: finite, in range, not silent, the same every time', (id) => {
    const x = renderSynth(id)!;
    expect(x.length).toBeGreaterThan(400);
    let peak = 0, sq = 0;
    for (const v of x) { expect(Number.isFinite(v)).toBe(true); peak = Math.max(peak, Math.abs(v)); sq += v * v; }
    expect(peak).toBeLessThanOrEqual(1);
    expect(peak).toBeGreaterThan(0.3);
    expect(Math.sqrt(sq / x.length)).toBeGreaterThan(0.005);
    expect(renderSynth(id)).toEqual(x);
  });
  test.each([...SYNTH_LOOPS])('%s joins up: its seam is no bigger than its ordinary steps', (id) => {
    const x = renderSynth(id)!;
    let step = 0;
    for (let i = 1; i < x.length; i++) step = Math.max(step, Math.abs(x[i] - x[i - 1]));
    expect(Math.abs(x[0] - x[x.length - 1])).toBeLessThanOrEqual(step * 1.5);
  });
});

/** The goblins with a job, the camp, the merchant and the coins. */
const FIGHTS: readonly ((r: () => number) => Plan)[] = [composeSledgeDrag, composeDeadFall, composeStoneDoors, composeCoffer,
  ...(['start', 'stop'] as const).map((what) => (r: () => number) => composeSledge(what, r)), ...(['call', 'free'] as const).map((what) => (r: () => number) => composeCaptive(what, r)), ...(['crouch', 'land'] as const).map((what) => (r: () => number) => composeLeap(what, r)),
  ...(['grow', 'shut', 'wither'] as const).map((what) => (r: () => number) => composeThorns(what, r)), ...(['wake', 'tick', 'slips'] as const).map((what) => (r: () => number) => composeSeal(what, r)),
  () => composeMoment(false, 0), () => composeMoment(true, 0), composeGraveWave, ...(['bucket', 'basket', 'barrel', 'graves', 'talk', 'greet', 'hush', 'door-open', 'door-shut'] as const).map((what) => (r: () => number) => composeFolk(what, r))];
/** The oath, the war and the beasts (oath-sounds.ts, war-sounds.ts, lamp-sounds.ts, furrow-sounds.ts). */
const STORIES: readonly ((r: () => number) => Plan)[] = [composeRodFills, composeRodsDark, composeBedDrops, composeCrossbowReload, ...(['coils', 'leaps', 'dives', 'lands', 'slaps'] as const).map((what) => (r: () => number) => composePike(what, r)), composeOxStep, composeFenceBreaks, composeBoarCrash, composeWolfHowl, ...(['starts', 'runs', 'falls'] as const).map((what) => (r: () => number) => composeDeer(what, r)),
  ...(['hit', 'catches', 'burnt', 'falls', 'lifts'] as const).map((what) => (r: () => number) => composeDoor(what, r)), composeForks, (r) => composeRing('breaks', r), (r) => composeRing('shoved', r), composeDoorsWalk, composeHandsUp,
  (r) => composeWarWagon('slides', r), (r) => composeWarWagon('apart', r), ...(['holds', 'bumps', 'breaks'] as const).map((how) => (r: () => number) => composeGateRammed(how, r)), ...(['cracks', 'falls', 'coat'] as const).map((what) => (r: () => number) => composeIceWall(what, r)),
  composeBucketFreezes, composeRamSwing, composeHauled, composeIceMelts, composeShieldsMarch,
  (r) => composeMirror('breaks', r), (r) => composeMirror('up', r), composeSunMark, composeSunFalls, composeSunBlind, composeLidCloses, composeSunHeld, composePitFire, composeSchoolBell, (r) => composeGlassDome('shuts', r), (r) => composeGlassDome('breaks', r),
  composeChalkLands, composeArcaneGathers, composeArcaneLetsGo, composeHillSlides, composeStaffBreaks, composeStagStrikes, composePoleDrops, (r) => composeForksStamp('one', r), (r) => composeForksStamp('all', r),
  (r) => composeLane('opens', r), (r) => composeLane('shuts', r), composeWaterWalls, composeArmTurns, composeArmStops, composeChurchBell, (r) => composeLordWave('piles', r), (r) => composeLordWave('rolls', r), composeLakeFloods,
  (r) => composeArmTorn('heaves', r), (r) => composeArmTorn('loose', r), (r) => composeArmTorn('drops', r), (r) => composeLord('climbs', r), (r) => composeLord('dives', r), composeLordSits, composeBubbles, (r) => composeOxBell('walks', r), (r) => composeOxBell('set', r),
  ...(['slow', 'quick', 'wrapped', 'sword'] as const).map((how) => (r: () => number) => composeChainKnock(how, r)), composeFarKnocks, composeWatchmanFalls,
  ...(['tug', 'off'] as const).map((what) => (r: () => number) => composeQuilt(what, r)), ...(['bleat', 'loose'] as const).map((what) => (r: () => number) => composeGoats(what, r)), ...(['drops', 'set', 'pulled'] as const).map((what) => (r: () => number) => composeSupperPot(what, r)), composeBellRags, ...(['hears', 'draws', 'fists', 'eats', 'sulks', 'sits'] as const).map((what) => (r: () => number) => composeTroll(what, r)), (r) => composeTower('leg', r), (r) => composeTower('falls', r),
  (r) => composeStew('thrown', r), (r) => composeStew('lands', r), composeCookDrops, composeCookSwings, ...(['shake', 'off', 'crash'] as const).map((what) => (r: () => number) => composeLids(what, r)), ...(['heaves', 'stone', 'lands', 'hammers', 'breaks', 'horn', 'door', 'sets'] as const).map((what) => (r: () => number) => composeKing(what, r))];
const ROAD: readonly ((r: () => number) => Plan)[] = [...(['bite', 'taut', 'snap'] as const).map((what) => (r: () => number) => composeRoot(what, r)), composeYokeBreaks, ...(['drop', 'stir', 'sprout'] as const).map((what) => (r: () => number) => composePod(what, r)), ...(['falls', 'up', 'sulks'] as const).map((what) => (r: () => number) => composeChair(what, r)), composeHamLands, composeAntlersFall, ...FIGHTS, ...(['songbird', 'insect', 'woodpecker', 'pigeon', 'jay', 'bough', 'leaves', 'owl', 'cricket', 'fox', 'oldTrunk', 'oldDrop', 'oldBird', 'oldSmall', 'passStone', 'passBird', 'passGust'] as const).map((what) => (r: () => number) => composeLand(what, r)), ...(['axe', 'dig', 'pick', 'door', 'club', 'jar'] as const).map((what) => (r: () => number) => composeWork(what, r)), (r) => composeShore('lap', r), (r) => composeShore('plop', r), composeBrook, (r) => composeFall(true, r), (r) => composeFall(false, r), ...(['goblin', 'pair', 'brute', 'bones', 'cult'] as const).map((who) => (r: () => number) => composeIdle(who, r)), composeTroughDrip, composeLampOn, (r) => composeIceBody('set', r), (r) => composeIceBody('break', r), composeLampCatch, composeShadesCome, composeDeadRise, composeRelief, composeDrumBeat, composeDrumBreak, composePotBurst, composeReload, composeBoltLands, composeWheelBlock, composeSting, composeBeesGone, composeBees, composeCampMade, composeFireLit, composeFireOut, composeCampFire, composeSit, composeRise, composeCook, composeBellsSet, composeBellsRing, composeSnareSet, composeSnareSnap, composeTrapTaken, composeCoins, composeBuy, composeHorse, composeWagonCreaks];
/** Every plan any recipe can make: to hold them to the clips that exist. */
function everyPlan(): Plan[] {
  const out: Plan[] = [], r = seeded(1);
  const rounds = 12, own = seeded(2);
  for (let round = 0; round < rounds; round++) {
    // Sample all footstep variants independently of how many random draws the spell recipes use.
    out.push(composeFootstep(() => round / rounds));
    for (const el of ELEMENT_NAMES) {
      out.push(composeElement(el, r), composeCharge(el), composeFlight(el), composeImpact(el, 0.4, r), composeImpact(el, 2, r), composeMissileLand(el, 1, r), composeHit(el, 20, r), composeHit(el, 4, r, true, true), composeQueue(el, r), composeDeath('swarmer', el, r), composeDeath('brute', el, r));
      for (const m of WEAPON_MOVES) out.push(composeMove(m, el, r));
      for (const arm of ['sword', 'maul', 'spear', 'whip'] as const) for (const at of [0, 1, 2]) out.push(composeBlow(arm, at, el, 12, round % 2 > 0, r));
      for (const sh of SHAPE_NAMES) for (const n of [1, 3, 5]) { out.push(composeSpell({ els: { [el]: n }, shape: sh, form: sh === 'force' ? 'stream' : undefined }, r), composeSustain({ els: { [el]: n }, shape: sh })); const stop = composeStop({ els: { [el]: n }, shape: sh }, r); if (stop) out.push(stop); }
    }
    {
      const flame: SpellSound = { els: { fire: 1, lightning: 1 }, shape: 'beam', lead: 'fire' };
      out.push(composeSpell(flame, r), composeSustain(flame, r), composeStop(flame, r)!);
    }
    for (const sh of SHAPE_NAMES) out.push(composeShape(sh));
    for (const k of INTERACTIONS) out.push(composeInteraction(k, r));
    for (const k of ENEMY_KINDS) out.push(composeTelegraph(k, r), composeStrike(k, r), composeDeath(k, null, r), composeHit(null, 8, r, true, false, k));
    for (const k of UI_SOUNDS) out.push(composeUi(k));
    out.push(composeVineHit(null, 8, true, r), composeVineHit('fire', 8, false, r), composeVineBreak(r), composeArrow('body', r), composeArrow('ground', r), composeArrow('wall', r), composeHit(null, 3, r), composeChargeFull('arcane'), composeChargeFull('earth'), composeChargeFull('life'), composeHeal(r), composeDowned(), composeBench(0), composeDry(), ...ENEMY_KINDS.map((k) => composeFootstep(r, k)), composeBlink(), composeBlocked(r), composeRockBreak(r), composeRain(), composeSteamCloud(), composeSpring(), composeSparkField(), composeBurning(), composeFloorFire(), composeHorn(), composeBindingBack(), composeSigilBlocked(), composeShieldBlocked(), composeConcLow(), composeDispel(), composeCoatSpent(), composeChargeBurst(), composeBoil(), composeStinger('wave'), composeStinger('clear'), composeStinger('lose'));
    out.push(composeHammerRise(), composeHammerBlow(r), composeBoltWarning(), composeBolt('wet', r), composeBolt('dry', r), composeBolt('sea', r), composeCrystalWild(r), composeCrystalFalter(), composeWagonHeave(r), composeWagonRoll(0, r), composeWagonCrash(r), composeRingGrind(r), composeRingLand(), composePortalRip(), composePortalSnap(r), composeLetterLift(), composeLetterOpen(), composeLanternHome());
    out.push(composeCrystalFlash(), composeRingClang(1), composeRingClang(2), composeRingClang(3, true), composeGateOpen(), composeDoorsShut(), composeWave(r), composeLampOut(r), composeSoldiers(), composePaneHit(r), composePaneBurst(), composePaneUp(), composeFloeGrind(), composeFloeSinks(), composeRoadOpens(), composeEvening(r), composeCheer(), composeCheerAfter(), composeRainStop());
    for (const el of ['fire', 'cold', 'life', 'shield', 'water', 'earth'] as const) out.push(composeCaster(el));
    for (const make of ROAD) out.push(make(r));
    // (their own draws, so that adding a story deals nothing else anew)
    for (const make of STORIES) out.push(make(own));
    out.push(composeShieldKnock('wood', own), composeShieldKnock('worn', own), composeShieldBreaks(own), composeRockStops(own));
    for (const on of ['grass', 'dirt', 'leaves', 'snow', 'water', 'planks'] as const) out.push(composeFootstep(r, null, on));
    for (const who of ['goblin', 'brute'] as const) for (let n = 0; n < CRIES[who].gains.length; n++) out.push(composeCry(who, n, 1, 0));
  }
  return out;
}

describe('recipes', () => {
  test('every clip a recipe names exists, and every bank clip is used', () => {
    const kitClips = [FIRE_KIT, ...Object.values(BUILT_IN_KITS), ...LIFE_STUDIES.map((s) => s.kit)].flatMap(layersOf).flatMap((l) => l.clips);
    const known = new Set([...BANK.map((c) => c.id), ...SYNTH_IDS]), waiting = BANK.map((c) => c.id).filter((c) => !NEW_ARM_SOUNDS && c.startsWith('arm-swap-')); // (only in the gallery yet)
    const used = new Set([...everyPlan().flatMap(clipsOf), ...kitClips, ...waiting]);
    expect([...used].filter((c) => !known.has(c))).toEqual([]);
    const game = new Set([...everyPlan().flatMap(clipsOf), ...Object.values(BUILT_IN_KITS).flatMap(layersOf).flatMap((l) => l.clips)]);
    expect([...game].filter((c) => LAB_ONLY.test(c)), 'the game does not load the clips only the Lab plays').toEqual([]);
    expect(BANK.map((c) => c.id).filter((c) => !used.has(c))).toEqual([]);
  });
  test.each([
    ['force', 'y-frost-puff'], ['place', 'y-frost-fog'], ['area', 'sp-nova-cold'],
  ])('the Frost Lab %s demo plays its own cast without glass or shimmer', (cast, clip) => {
    const { sink } = online(`cold,cold/${cast}`, 170);
    const clips = [...sink.plays, ...sink.live.values()].flatMap(clipsOf);
    expect(clips.some((id) => id.startsWith(clip))).toBe(true);
    expect(clips.some(id => id === 'y-shimmer' || id.startsWith('ice-hit-'))).toBe(false);
    if (cast === 'place') expect(clips).toContain('y-frost-crackle');
  });

  test.each([
    ['life', 'force', 'y-grace-bow'], ['life', 'place', 'y-grace-bow'], ['life', 'area', 'y-pulse-beat'],
    ['arcane', 'force', 'y-plasma-break'], ['arcane', 'place', 'y-plasma-fuse'], ['arcane', 'area', 'sp-nova-arcane'],
  ])('%s %s plays its dedicated cast', (el, cast, onset) => {
    const { sink } = online(`${el},${el}/${cast}`, 170);
    const clips = [...sink.plays, ...sink.live.values()].flatMap(clipsOf);
    expect(clips.some((id) => id.startsWith(onset))).toBe(true);
    expect(clips.some((id) => /^(life-chime|water-gurgle|y-rise|y-arcane)/.test(id))).toBe(false);
    if (cast === 'place') expect(clips).toContain(el === 'life' ? 'y-life-breath' : 'y-plasma-blast');
  });

  test('Life in the game mixes the picked versions, and the Lab mixes any part', () => {
    const picked = lifeStudy(new Map([['beamStart', 4], ['beam', 3], ['place', 4], ['ground', 1], ['tick', 4], ['burst', 2]]));
    const flat = (kit: Kit) => Object.fromEntries((['beamStart', 'beam', 'place', 'ground', 'tick', 'burst', 'land'] as const)
      .map((k) => [k, kit[k]?.map((l) => ({ ...l, rate: l.rate ?? 1, at: l.at ?? 0, gain: Math.round(l.gain * 1e4) }))]));
    expect(flat(BUILT_IN_KITS.life)).toEqual(flat(picked));
    expect(lifeStudy(new Map([['beam', 0]])).beam).toBe(BUILT_IN_KITS.life.beam);
    for (const { kit } of LIFE_STUDIES) for (const layer of layersOf(kit)) {
      for (const clip of layer.clips) expect(layer.loop ? SYNTH_LOOPS.has(clip) : SYNTH_IDS.includes(clip)).toBe(true);
    }
  });

  test('healing ticks and both beam loops use their own textures', () => {
    expect(clipsOf(composeHeal())).toEqual(['y-grace-bow']);
    expect(clipsOf(composeSustain({ shape: 'beam', els: { life: 2 } }))).toEqual(['y-canopy-flow']);
    expect(clipsOf(composeSustain({ shape: 'beam', els: { arcane: 2 } }))).toEqual(['y-plasma-core', 'y-plasma-edge']);
  });

  test('casts the Life and Arcane kits leave out are made of the picked sounds too', () => {
    for (const el of ['life', 'arcane'] as const) {
      const picked = new Set(layersOf(BUILT_IN_KITS[el]).flatMap((l) => l.clips)), v = ELEMENTS[el];
      for (const clip of [...v.body.map(([c]) => c), ...v.hit, ...v.impact]) expect(picked, clip).toContain(clip);
    }
    expect(clipsOf(composeSustain({ shape: 'spray', els: { life: 2, water: 1 }, lead: 'life' }))).toContain('y-canopy-flow');
    expect(clipsOf(composeSustain({ shape: 'beam', els: { water: 1, arcane: 1 }, lead: 'water' }))).toContain('y-plasma-core');
    const swing = composeMove('strike', 'life', seeded(1)).layers.find((l) => l.clip === 'y-grace-bow')!;
    expect(swing.hold + swing.release, 'a swing gets the short bow, as a heal does').toBeLessThan(0.3);
    expect(composeMove('parry', 'life', seeded(1)).layers.map((l) => l.clip)).not.toContain('y-grace-bow');
    expect(clipsOf(composeMove('strike', 'arcane', seeded(1)))).toContain('y-plasma-break');
    const attack = (el: 'life' | 'arcane') => composeSpell({ shape: 'conjure', els: { [el]: 2 } }, seeded(1)).layers.find((l) => l.clip === ELEMENTS[el].hit[0])!.gain / ELEMENTS[el].gain;
    expect(attack('life') / attack('arcane'), 'the bowed strings come in at half level').toBeCloseTo(0.5);
  });

  test("a spray holds its element's kit only if the kit has one, and an ownerless impact stays plain", () => {
    expect(clipsOf(composeSustain({ shape: 'spray', els: { lightning: 2 } }))).toContain(BUILT_IN_KITS.lightning.beam[0].clips[0]);
    expect(composeImpact('arcane', 1.6, seeded(1), false).name).toBe('impact:arcane');
  });

  test('the blast fuse keeps its speed at full strength', () => {
    const plan = composeSpell({ shape: 'place', els: { arcane: 5 } });
    expect(plan.layers.find((l) => l.clip === 'y-plasma-fuse')?.rate).toBe(1);
  });

  test('spray wind and ice have independent starting points and loop lengths', () => {
    const spray: SpellSound = { els: { cold: 2 }, shape: 'spray' };
    const r = seeded(41), a = composeSustain(spray, r), b = composeSustain(spray, r);
    expect(clipsOf(a)).toEqual(['y-frost-wind', 'y-frost-crackle']);
    expect(new Set([...a.layers, ...b.layers].map(l => l.offset)).size).toBe(4);
    expect(a.layers.every(l => l.loop && SYNTH_LOOPS.has(l.clip))).toBe(true);
    expect(new Set(clipsOf(a).map(id => renderSynth(id)!.length)).size).toBe(2);
  });

  test.each([
    ['lightning,lightning/force', 'kit:beam', 'y-arc-flash'],
    ['lightning,lightning/place', 'kit:place', 'y-arc-strike'],
    ['lightning,lightning/area', 'nova:lightning:2', 'sp-nova-lightning'],
    ['lightning,lightning/weapon', 'kit:force', 'y-arc-flash'],
    ['lightning/self', 'kit:self', 'y-arc-discharge'],
  ])('Lightning demo %s plays its own cue and only the strike rolls thunder', (spell, name, clip) => {
    const { sink } = online(spell, 170);
    const cast = sink.plays.find(p => p.name === name);
    expect(cast?.layers.some((l) => l.clip.startsWith(clip))).toBe(true);
    const thunder = sink.plays.flatMap(p => p.layers).filter(l => l.clip === 'thunder-crack');
    expect(thunder).toHaveLength(name === 'kit:place' ? 1 : 0);
    if (thunder.length) expect(thunder[0].hold).toBeGreaterThan(0);
    if (name === 'kit:beam') {
      expect(sink.started.some(id => id.startsWith('chan:'))).toBe(true);
      expect(sink.plays.flatMap(clipsOf).filter(id => id.startsWith('y-arc-hop-')).length).toBeGreaterThan(1);
    }
  });

  test('the end of a held spell is varied and evened like any other sound', () => {
    const { sink } = online('fire,fire/force', 400);
    const ends = sink.plays.flatMap((p) => p.layers).filter((l) => l.clip.startsWith('sp-fire-spray-stop-'));
    expect(ends.length).toBeGreaterThan(0);
    for (const l of ends) expect(l.lowpass).toBeGreaterThan(0);
  });

  test('a sword is drawn, swung and lands with no rune bell in it', () => {
    const bell = /^(y-sigil|sigil-gong|y-shimmer|y-arcane)/, blade: SpellSound = { els: { sigil: 1 }, shape: 'conjure', lead: 'sigil', form: 'weapon' };
    for (let i = 0; i < 12; i++) {
      const r = seeded(i), drawn = composeSpell(blade, r), flame = composeSpell({ ...blade, els: { sigil: 1, fire: 1 } }, r);
      expect(clipsOf(drawn)).toEqual(['sword-draw']);
      expect(clipsOf(flame).some((c) => c.startsWith('fire-'))).toBe(true);
      for (const p of [drawn, flame, composeMove('strike', 'sigil', r), composeHit('sigil', 8, r, true, true), composeHit('fire', 20, r, true, true)]) expect(clipsOf(p).filter((c) => bell.test(c)), p.name).toEqual([]);
      expect(clipsOf(composeHit('sigil', 8, r, true, true))[0]).toMatch(/^sword-hit-/);
    }
    // the whole path, from the sim's events: conjure the blade beside a dummy, then a Strike at it, while a partner's beam is the last thing to touch it
    const w = createWorld(7, 1), sink = new FakeSink(), dir = new SoundDirector(sink, seeded(5)), d = parseDemo('sigil/weapon;strike')!;
    w.bodies.x[0] = 0; w.bodies.y[0] = -3.8;
    for (let t = 0; t < 340; t++) { step(w, [demoInput(w, t, 0, d)]); w.bodies.lastKind.fill(HIT_KIND.channel); dir.afterStep(w, () => true); dir.frame(w, ear, t / 60); }
    const clips = sink.plays.filter((p) => !p.name.startsWith('queue')).flatMap(clipsOf);
    expect(clips).toContain('sword-draw');
    expect(clips.some((c) => c.startsWith('sword-hit-')), 'a landed Strike cuts').toBe(true);
    expect(clips.filter((c) => bell.test(c))).toEqual([]);
  });

  test('a goblin killed by a plain blow dies with no bell and no struck rock; a spell still brings its element', () => {
    const dies = (el: number, shape: number): string[] => {
      const s = new FakeSink(), d = new SoundDirector(s, seeded(3)), w = createWorld(7, 1);
      w.events = [{ tick: 1, kind: 'fizzle', who: 9, x: 1, y: 1, ev: EV.death, look: ARCH.swarmer, el, shape }];
      d.afterStep(w, () => true); d.frame(w, ear, 1);
      return s.plays.flatMap(clipsOf);
    };
    for (const el of [EL.sigil, EL.earth]) expect(dies(el, HIT_KIND.melee), `melee ${el}`).toEqual([expect.stringMatching(/^goblin-die-/)]);
    expect(dies(EL.fire, HIT_KIND.melee)[1]).toMatch(/^fire-/);
    expect(dies(EL.earth, HIT_KIND.missile)[1]).toMatch(/^(earth-hit|debris)/);
    expect(clipsOf(composeDeath('swarmer', 'sigil', seeded(1)))).not.toContain('y-sigil');
  });

  /** Every sound a demo cast makes near a standing brute, by the step it came in (runes, feet and the brute's own left out). */
  const soundsOf = (spell: string, ticks = 100, foe = false): Map<number, Plan[]> => {
    const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), sink = new FakeSink(), dir = new SoundDirector(sink, seeded(5)), d = parseDemo(spell)!, out = new Map<number, Plan[]>();
    devRefillRunes(w, 0);
    if (foe) { w.bodies.x[0] = 0; w.bodies.y[0] = 0; spawnEnemy(w, ARCH.brute, 3, 0); }
    for (let t = 0; t < ticks; t++) {
      step(w, [demoInput(w, t, 0, d)]); dir.afterStep(w, () => true); dir.frame(w, ear, t / 60);
      const now = sink.plays.splice(0).filter((p) => !/^(queue|foot|tell|strike|bind)/.test(p.name));
      if (now.length) out.set(t, now);
    }
    return out;
  };

  test('a cast is one sound: nothing older plays over it in the same step', () => {
    for (const el of ELEMENT_NAMES) for (const c of ['area', 'place', 'weapon', 'self', 'force']) {
      const plans = [...soundsOf(`${el}/${c}@3,0`)].find(([, ps]) => ps.some((p) => /^(kit:(?!tick|land)|blink|[a-z]+:[a-z+]+:\d)/.test(p.name)))?.[1] ?? [];
      // a heal's tick on you and the bolt's own zap are the spell working
      expect(plans.filter((p) => p.name !== 'kit:tick' && !(el === 'lightning' && p.name === 'kit:land')).map((p) => p.name).length, `${el}/${c}: ${plans.map((p) => p.name)}`).toBeLessThanOrEqual(1);
    }
  });

  test('a Blink is its own sound, and the fire it leaves goes off where you stood', () => {
    expect([...soundsOf('shield/force@3,0').values()].flat().map((p) => p.name)).toEqual(['blink']);
    const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), at: [string, number][] = [], d = new SoundDirector(Object.assign(new FakeSink(), { play: (p: Plan, place: { pan: number }) => at.push([p.name, place.pan]) }), seeded(5)), demo = parseDemo('shield,fire/force@9,0')!;
    devRefillRunes(w, 0); w.bodies.x[0] = 0; w.bodies.y[0] = 0;
    for (let t = 0; t < 60; t++) { step(w, [demoInput(w, t, 0, demo)]); d.afterStep(w, () => true); d.frame(w, ear, t / 60); }
    expect(w.bodies.x[0]).toBeGreaterThan(4);
    const fire = at.filter(([n]) => n === 'impact:fire');
    expect(fire).toHaveLength(1);
    expect(Math.abs(fire[0][1])).toBeLessThan(0.05);
  });

  test('an Arcane cast on yourself is what it strips off, if anything', () => {
    const w = createWorld(7, 1), s = new FakeSink(), d = new SoundDirector(s, seeded(3)), at = { tick: 1, who: 0, x: 0, y: 0 };
    w.seats.castId[0] = 4; w.seats.castQueue[0] = EL.arcane; w.seats.castLen[0] = 1;
    w.events = [{ ...at, kind: 'note', src: 0, ev: EV.dispel, amount: 1 }, { ...at, kind: 'cast', look: EL.arcane }];
    d.afterStep(w, () => true); d.frame(w, ear, 1);
    expect(s.plays.map((p) => p.name)).toEqual(['cast:dispel']);
    w.seats.castId[0] = 2; // the same runes as a blast that strips somebody: both are heard
    d.afterStep(w, () => true); d.frame(w, ear, 2);
    expect(s.plays.slice(1).map((p) => p.name).sort()).toEqual(['cast:dispel', 'nova:arcane:1']);
  });

  test('a held spell touches without a punch, and a zap lands once; a boulder still thuds', () => {
    for (const el of ['arcane', 'water', 'cold', 'fire', 'lightning']) {
      const plans = [...soundsOf(`${el}/force@3,0`, 100, true).values()].flat().filter((p) => !p.name.startsWith('hit:plain')); // (the brute's own blow at you)
      expect(plans.flatMap(clipsOf).filter((c) => c.startsWith('punch')), el).toEqual([]);
      expect(plans.some((p) => /^(hit:|kit:land)/.test(p.name)), `${el} still lands`).toBe(true);
      if (el === 'lightning') expect(plans.some((p) => p.name.startsWith('hit:'))).toBe(false);
    }
    expect([...soundsOf('earth/force@3,0', 200, true).values()].flat().flatMap(clipsOf).some((c) => c.startsWith('sp-hit-earth'))).toBe(true);
  });

  test('taking a thing back is one short, quiet sound, however many go', () => {
    const w = createWorld(7, 1), s = new FakeSink(), d = new SoundDirector(s, seeded(3)), at = { tick: 1, who: 0, x: 0, y: 0 };
    w.events = [EL.shield, EL.shield, EL.shield].map((look): SimEvent => ({ ...at, kind: 'burst', amount: 0.6, look, ev: EV.dismiss }));
    w.events.push({ ...at, kind: 'cancel', look: EL.shield });
    d.afterStep(w, () => true); d.frame(w, ear, 1);
    expect(s.plays.map((p) => p.name)).toEqual(['dismiss:shield']);
    for (const el of ['shield', 'sigil'] as const) for (const l of composeDismiss(el).layers) { expect(l.gain).toBeLessThanOrEqual(0.5); expect(l.attack + l.hold + l.release).toBeLessThan(0.35); }
    w.events = [{ ...at, kind: 'cancel', look: EL.fire }];
    d.afterStep(w, () => true); d.frame(w, ear, 2);
    expect(s.plays[1].name).toBe('cancel'); // runes that cancel over nothing still say so
  });

  test("the healing burst is the beam's bow and leaves, with nothing of the healing ring's over it", () => {
    for (const [spell, runes] of [['life/weapon', 1], ['life,life,life/weapon', 3]] as const) {
      const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), sink = new FakeSink(), dir = new SoundDirector(sink, seeded(5)), d = parseDemo(spell)!;
      let bursts = 0;
      for (let t = 0; t < 100; t++) { step(w, [demoInput(w, t, 0, d)]); bursts += w.events.filter((e) => e.kind === 'burst').length; dir.afterStep(w, () => true); dir.frame(w, ear, t / 60); }
      expect(bursts, `${runes} runes: the sim's burst event came`).toBeGreaterThan(0);
      expect(sink.plays.filter((p) => !/^(queue|foot)/.test(p.name)).map((p) => [p.name, clipsOf(p)])).toEqual([['kit:force', ['y-grace-bow', 'y-canopy-flow']]]);
    }
  });

  test("an archer's arrow lands as an arrow, in a body or on the ground, with none of Arcane's sounds", () => {
    const shoot = (x: number, turned = false, life = 40) => {
      loadRoom('sanctum');
      const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), sink = new FakeSink(), dir = new SoundDirector(sink, seeded(5));
      dir.underfoot = () => 'grass';
      w.bodies.x[0] = x; w.bodies.y[0] = 3;
      looseArrow(w, spawnEnemy(w, ARCH.caster, 0, -3, {}), 0, 1, 20);
      const j = w.missiles.alive.indexOf(1);
      w.missiles.life[j] = life;
      for (let t = 0; t < 200 && w.missiles.alive[j]; t++) { if (turned && t === 5) w.missiles.lastHit[j] = 0; step(w, [NO_INPUT]); dir.afterStep(w, () => true); dir.frame(w, ear, t / 60); }
      // the spent slot still names whom it hit: a later Arcane hit by the same body isn't an arrow
      const before = sink.plays.length;
      w.events = [{ tick: w.clock[0], kind: 'hit', who: 0, src: w.missiles.owner[j], x: 0, y: 3, amount: 5, look: EL.arcane }];
      dir.afterStep(w, () => true); dir.frame(w, ear, 9);
      expect(sink.plays.slice(before).map((p) => p.name)).toContain('hit:arcane');
      return { plays: sink.plays.slice(0, before), live: sink.live };
    };
    const body = shoot(0), ground = shoot(6), mirrored = shoot(6, true), wall = shoot(6, false, 4000);
    const arrows = (s: { plays: Plan[] }) => s.plays.flatMap(clipsOf).filter((c) => c.startsWith('arrow-'));
    expect(arrows(body)[0]).toMatch(/^arrow-body-/);
    for (const s of [body, ground, mirrored, wall]) expect(arrows(s)).toHaveLength(1);
    expect(arrows(ground)[0], 'its range flown out over grass').toMatch(/^arrow-ground-/);
    expect(arrows(mirrored)[0], 'one a Mirror turned still lands').toMatch(/^arrow-ground-/);
    expect(arrows(wall)[0], 'stopped by a wall, with grass at its foot').toMatch(/^arrow-wall-/);
    for (const s of [body, ground, wall]) expect([...s.plays, ...s.live.values()].flatMap(clipsOf).filter((c) => c.startsWith('y-plasma'))).toEqual([]);
  });

  test('a plant is chopped and breaks, with no punch and no cry', () => {
    const w = createWorld(7, 1, { room: 'sanctum', dummies: false });
    const names = (arch: number, look: number, ev?: number, kind: number = HIT_KIND.none) => {
      const sink = new FakeSink(), dir = new SoundDirector(sink, seeded(5)), i = spawnEnemy(w, arch, 0, -3, {});
      w.bodies.lastKind[i] = kind;
      w.events = [ev ? { tick: w.clock[0], kind: 'fizzle', who: i, x: 0, y: -3, look: arch, ev } : { tick: w.clock[0], kind: 'hit', who: i, src: -1, x: 0, y: -3, amount: 8, look }];
      dir.afterStep(w, () => true); dir.frame(w, ear, 1);
      return sink.plays.flatMap(clipsOf);
    };
    for (const a of [ARCH.thorns, ARCH.vine, ARCH.bramble]) {
      expect(names(a, 0).filter((c) => /^(vine|chop|punch)/.test(c))).toEqual([expect.stringMatching(/^vine-hit-/)]);
      expect(names(a, EL.fire).filter((c) => /^(vine|chop|punch)/.test(c)), 'a spray only burns it').toEqual([]);
      expect(names(a, EL.cold, undefined, HIT_KIND.melee).filter((c) => /^(vine|chop|punch)/.test(c)), 'an icy blade chops it').toEqual([expect.stringMatching(/^vine-hit-/)]);
      expect(names(a, 0, EV.death)).toEqual([expect.stringMatching(/^vine-break-/)]);
    }
    expect(names(ARCH.swarmer, 0, EV.death).some((c) => c.startsWith('goblin-die'))).toBe(true);
  });

  test('the Lab turret demo plays the spawn once', () => {
    const { sink, truth } = online('sigil,cold/tap', 170);
    expect(truth).toBe(1);
    expect(sink.plays.filter(p => p.layers.some(l => l.clip === 'y-turret-base'))).toHaveLength(1);
  });

  test('the turret spawn follows the obelisk animation and stays out of glyphs and firing', () => {
    for (const el of ['fire', 'cold', 'arcane'] as const) {
      const spawn: SpellSound = { shape: 'place', form: 'turret', lead: el, els: { sigil: 1, [el]: 1 } };
      const plan = composeSpell(spawn);
      expect(plan.layers.map(l => [l.clip, l.at])).toEqual([
        ['y-turret-base', 0], ['y-turret-lift', 0.14], ['y-turret-lock', 0.33],
      ]);
      expect(plan.layers.every(l => !l.loop)).toBe(true);
      const shot: SpellSound = { shape: el === 'arcane' ? 'beam' : 'spray', lead: el, els: { [el]: 1 } };
      for (const p of [composeSpell({ ...spawn, form: 'glyph' }), composeSpell(shot), composeSustain(shot)]) {
        expect(p.layers.some(l => l.clip.startsWith('y-turret-'))).toBe(false);
      }
    }
  });

  test('a kit takes over only while it is in use, and only the spells its element leads', () => {
    const flame: SpellSound = { els: { fire: 3 }, shape: 'spray', lead: 'fire' }, wet: SpellSound = { els: { water: 3 }, shape: 'spray', lead: 'water' };
    const before = composeSustain(flame).name;
    expect(clipsOf(composeStop(flame)!)).toEqual([expect.stringMatching(/^sp-fire-spray-stop-\d$/)]);
    useKit('fire', FIRE_KIT);
    try {
      expect(composeSustain(flame).layers.map((l) => l.clip)).toEqual(['fire-jet', 'fire-jet-sub']);
      expect(composeSpell(flame).name).toBe('kit:spray');
      expect(composeStop(flame)?.layers[0].clip).toMatch(/^fire-die/);
      expect(composeSpell({ ...flame, shape: 'nova' }).name).toBe('kit:nova');
      expect(composeSpell({ ...flame, shape: 'self' }).layers[0].clip).toMatch(/^fire-puff/);
      expect(composeSpell({ ...flame, shape: 'wall' }).name).not.toMatch(/^kit/);
      for (const p of [composeCharge('fire'), composeFlight('fire'), composeFloorFire(), composeBurning()]) expect(p.name).toMatch(/^kit:/);
      expect(composeHit('fire', 5, seeded(1), false).layers.every((l) => l.clip.startsWith('fire-puff'))).toBe(true);
      expect(composeImpact('fire', 1).name).toBe('kit:land');
      expect(clipsOf(composeStop(wet)!)).toEqual([expect.stringMatching(/^sp-water-spray-stop-\d$/)]);
      expect(composeSustain(wet).name).not.toMatch(/^kit/);
    } finally { useKit('fire', null); }
    expect(composeSustain(flame).name).toBe(before);
  });
  test('what a kit leaves out falls through to our own sounds', () => {
    const rock: SpellSound = { els: { earth: 2 }, shape: 'nova', lead: 'earth' }, ours = composeSpell(rock, seeded(1)).name;
    useKit('earth', { force: [{ clips: ['fire-catch'], gain: 0.5 }], flight: [] });
    try {
      expect(composeSpell(rock, seeded(1)).name).toBe(ours);
      expect(composeSpell({ ...rock, shape: 'force' }).name).toBe('kit:force');
      expect(composeImpact('earth', 1).name).not.toMatch(/^kit/);
      expect(composeFlight('earth').layers).toEqual([]);
      expect(composeStop(rock)).toBeNull();
    } finally { useKit('earth', null); }
  });
  test('a spell can have its own sound, and its own with one element in it', () => {
    const one = { clips: ['fire-catch'], gain: 0.5 }, two = { clips: ['fire-thud'], gain: 0.5 }, three = { clips: ['fire-lick'], gain: 0.5 };
    useKit('sigil', { place: [three], spells: { motes: [one], aura: [one], 'aura+lightning': [two], turret: [] } });
    try {
      const clip = (s: SpellSound) => composeSpell(s, seeded(1)).layers[0].clip;
      expect(clip({ els: { sigil: 1 }, shape: 'place', lead: 'sigil', form: 'motes' })).toBe('fire-catch');
      expect(clip({ els: { sigil: 1, cold: 1 }, shape: 'place', lead: 'sigil', form: 'glyph' })).toBe('fire-lick');
      expect(clip({ els: { sigil: 1, lightning: 1 }, shape: 'self', lead: 'sigil', form: 'aura' })).toBe('fire-thud');
      expect(composeSpell({ els: { sigil: 1, cold: 1 }, shape: 'place', lead: 'sigil', form: 'turret' }).layers).toEqual([]);
      expect(clip({ els: { sigil: 1, water: 1 }, shape: 'self', lead: 'water', form: 'aura' })).toBe('fire-catch');
    } finally { useKit('sigil', null); }
  });
  test('an aura loops only if its element has a loop', () => {
    useKit('sigil', { spells: { 'hold:aura+fire': [{ clips: ['fire-lick'], gain: 0.5, loop: true }] } });
    try {
      expect(composeAuraLoop('fire')?.layers[0].loop).toBe(true);
      expect(composeAuraLoop('cold')).toBeNull();
    } finally { useKit('sigil', null); }
  });
  test("a kit's rune tick is pitched by the element", () => {
    useKit('sigil', { spells: { queue: [{ clips: ['fire-catch'], gain: 0.3 }] } });
    try {
      const fire = composeQueue('fire').layers[0], water = composeQueue('water').layers[0];
      expect(fire.clip).toBe('fire-catch');
      expect(fire.rate).not.toBe(water.rate);
    } finally { useKit('sigil', null); }
  });
  test('dismissing is silent to a kit that has no sound for it', () => {
    expect(composeDismiss('sigil').name).toBe('dismiss:sigil');
    useKit('sigil', { dismiss: [{ clips: ['fire-catch'], gain: 0.5 }] });
    try { expect(composeDismiss('sigil')?.name).toBe('kit:dismiss'); } finally { useKit('sigil', null); }
  });
  test("a kit's held layers loop, and nothing else does", () => {
    const loops = new Set(BANK.filter((c) => c.loop).map((c) => c.id));
    for (const l of [...FIRE_KIT.hold, ...FIRE_KIT.beam, ...FIRE_KIT.status]) { expect(l.loop).toBe(true); for (const c of l.clips) expect(loops.has(c), c).toBe(true); }
    for (const l of [...FIRE_KIT.start, ...FIRE_KIT.stop, ...FIRE_KIT.launch, ...FIRE_KIT.burst, ...FIRE_KIT.land]) expect(l.loop).toBeFalsy();
  });
  test('sustained layers have looping clips', () => {
    const loops = new Set([...BANK.filter((c) => c.loop).map((c) => c.id), ...SYNTH_LOOPS]);
    for (const p of everyPlan()) for (const l of p.layers) if (l.loop) expect(loops.has(l.clip), `${p.name}: ${l.clip}`).toBe(true);
  });
  test('every gain is sane and every layer fades', () => {
    for (const p of everyPlan()) for (const l of p.layers) {
      expect(l.gain, p.name).toBeGreaterThan(0);
      // (a short knock or a long fall-away has little sound for its peak, and may need more)
      expect(l.gain, p.name).toBeLessThanOrEqual(1.6);
      expect(l.rate, p.name).toBeGreaterThan(0.2);
      expect(l.attack, p.name).toBeGreaterThan(0);
      expect(l.release, p.name).toBeGreaterThan(0.02);
    }
  });
  test('every shape of the sim falls into one the ear knows, and the casts of the brief are all there', () => {
    const sim = ['beam', 'spray', 'arc', 'missile', 'stream', 'nova', 'quake', 'discharge', 'patch', 'blast', 'geyser', 'strike', 'spring', 'swing', 'palm', 'imbue', 'self', 'blink', 'wave', 'ring', 'arcwall', 'drawnwall', 'ward', 'guard', 'turret', 'orbitals', 'motes', 'glyph', 'lineglyph', 'wand', 'weapon', 'aura', 'double'];
    for (const s of sim) expect(SHAPE_NAMES).toContain(shapeOf(s));
    expect(new Set(sim.map(shapeOf)).size).toBe(SHAPE_NAMES.length);
    expect(shapeOf('nova')).toBe('nova');
    expect(shapeOf('todo')).toBe('force');
  });
  test('the same elements in different shapes are different structures, and elements differ in one shape', () => {
    const sig = (p: Plan) => p.layers.map((l) => `${l.clip}@${l.at}/${l.attack}/${l.hold}`).sort().join();
    const r = () => 0;
    const shapes = SHAPE_NAMES.map((shape) => sig(composeSpell({ els: { fire: 2 }, shape }, r)));
    expect(new Set(shapes).size).toBe(SHAPE_NAMES.length);
    const els = ELEMENT_NAMES.map((e) => sig(composeSpell({ els: { [e]: 2 }, shape: 'force' }, r)));
    expect(new Set(els).size).toBe(ELEMENT_NAMES.length);
  });
  test('a mix keeps its lead on top, and runes change the plan', () => {
    const p = composeSpell({ els: { earth: 2, fire: 1 }, shape: 'wall', lead: 'fire' }, () => 0);
    const fire = p.layers.find((l) => l.clip.startsWith('fire-burst'))!, earth = p.layers.find((l) => l.clip.startsWith('earth-hit') && l.at > 0.3)!;
    expect(fire.gain).toBeGreaterThan(earth.gain);
    const one = composeSpell({ els: { fire: 1 }, shape: 'wall' }, () => 0), five = composeSpell({ els: { fire: 5 }, shape: 'wall' }, () => 0);
    expect(five.layers.some((l) => l.clip === 'y-sub')).toBe(true);
    expect(one.layers.some((l) => l.clip === 'y-sub')).toBe(false);
    expect(five.wet).toBeGreaterThan(one.wet);
  });
  test('each ring opens with a sound of its own, and no fireball or rock lands with a boom', () => {
    const r = seeded(2), nova = (els: SpellSound['els'], lead?: ElementName) => composeSpell({ els, shape: 'nova', lead }, r);
    for (const el of ['fire', 'earth', 'water', 'shield', 'sigil', 'cold', 'lightning', 'arcane', 'ice'] as const) for (const n of [1, 2, 5]) {
      const clips = clipsOf(nova({ [el]: n }));
      expect(clips).toHaveLength(1);
      expect(clips[0]).toMatch(new RegExp(`^sp-nova-${el}${n > 1 && (el === 'fire' || el === 'ice') ? '-big' : ''}-\\d$`));
    }
    for (const el of ['fire', 'earth'] as const) expect(clipsOf(composeMissileLand(el, 1.6, r))[0]).toMatch(new RegExp(`^sp-missile-lands-${el}`));
    expect(clipsOf(composeMissileLand('water', 1.6, r))).toEqual([expect.stringMatching(/^sp-missile-lands-earth/), expect.stringMatching(/^water-splash/)]);
  });
  test('the stream of ice plays its recording, and a weapon\'s burst of Ice does not', () => {
    const ice = (form: string) => clipsOf(composeSpell({ els: { ice: 1 }, shape: 'force', form }, seeded(2)));
    expect(ice('stream')).toEqual([expect.stringMatching(/^sp-ice-beam-start-\d$/)]);
    expect(ice('imbue').filter(c => c.startsWith('sp-ice-beam-start'))).toEqual([]);
  });
  test('a recorded spell keeps its other elements under it, and its runes make it louder and lower', () => {
    const r = seeded(2), mixed = composeSpell({ els: { fire: 1, water: 1, life: 1 }, shape: 'nova', lead: 'fire' }, r).layers;
    expect(mixed.map((l) => l.clip.replace(/-\d$/, '')).sort()).toEqual(['sp-nova-fire-big', 'sp-nova-water', 'y-grace-bow']);
    expect(Math.max(...mixed.map((l) => l.gain))).toBe(mixed[0].gain);
    const wet = composeSpell({ els: { fire: 1, water: 1 }, shape: 'nova', lead: 'water' }, r).layers;
    expect(wet[1].clip).toMatch(/^sp-nova-fire/); expect(wet[1].gain).toBeLessThan(wet[0].gain);
    const one = composeSpell({ els: { water: 1 }, shape: 'nova' }, r).layers[0], five = composeSpell({ els: { water: 5 }, shape: 'nova' }, r).layers[0];
    expect(five.gain).toBeGreaterThan(one.gain); expect(five.rate).toBeLessThan(one.rate); expect(five.rate).toBeGreaterThan(0.8);
    // a fireball is one sound; any other thrown rock is a rock, with its element on it
    expect(clipsOf(composeSpell({ els: { fire: 1, earth: 1 }, shape: 'missile', lead: 'fire' }, r))).toEqual([expect.stringMatching(/^sp-throw-fire/)]);
    expect(clipsOf(composeSpell({ els: { water: 1, earth: 1 }, shape: 'missile', lead: 'water' }, r))).toEqual([expect.stringMatching(/^sp-throw-earth/), expect.stringMatching(/^water-splash/)]);
  });
  test('at most three elements sound at once', () => {
    const els = Object.fromEntries(ELEMENT_NAMES.slice(0, 5).map((e) => [e, 1])) as Record<ElementName, number>;
    expect(runesOf(els)).toBe(5);
    const hits = composeSpell({ els, shape: 'force' }, () => 0).layers.filter((l) => !l.loop && !l.clip.startsWith('y-whoosh') && l.clip !== 'y-sub');
    expect(hits.length).toBe(3);
  });
});

/** Runs seat 1's `spell` over a laggy link, with page A (seat 0) hearing it. */
function online(spell: string, ticks: number, latency = 12, a0?: (w: World) => void) {
  const hub = new LoopbackHub(2, { latency });
  const [a, b] = [0, 1].map((s) => new RollbackSession(createWorld(7, 2), hub.endpoint(s), [0, 1], 1, false));
  a0?.(a.world);
  const sink = new FakeSink(), dir = new SoundDirector(sink, seeded(5));
  let truth = 0;
  a.hooks = {
    after: (w) => { if (a.replaying) dir.replayStep(w, 0); else dir.afterStep(w, () => false); },
    postRewind: (w) => dir.postRewind(w),
  };
  b.hooks = { after: (w) => { if (!b.replaying) truth += w.events.filter((e) => e.kind === 'cast' && e.who === 1).length; } };
  const d = parseDemo(spell)!;
  for (let f = 0; f < ticks; f++) {
    for (const [x, p] of [[a, 0], [b, 1]] as const) {
      x.poll();
      if (x.nextScheduled <= x.tick + x.delay) x.pushLocal(p === 1 ? demoInput(x.world, x.tick, 1, d) : NO_INPUT);
      x.flush();
      x.advance(1);
    }
    hub.tick();
    dir.frame(a.world, ear, f / 60);
  }
  return { sink, dir, truth, a };
}

describe('the director', () => {
  const world = () => createWorld(7, 2);
  const ev = (o: Partial<SimEvent>): SimEvent => ({ tick: 1, kind: 'hit', who: 5, x: 1, y: 1, ...o });
  const fire = (d: SoundDirector, w: World, events: SimEvent[], now = 1) => { w.events = events; d.afterStep(w, (s) => s === 0); d.frame(w, ear, now); };

  test('does nothing before audio can play', () => {
    const s = new FakeSink(), d = new SoundDirector(s), w = world();
    s.ready = false;
    fire(d, w, [ev({ amount: 9 })]);
    expect(s.plays).toEqual([]);
    s.ready = true;
    d.frame(w, ear, 2);
    expect(s.plays).toEqual([]); // and what happened before doesn't all come out at once
  });
  test('sets the room\'s reverb', () => {
    const s = new FakeSink(), d = new SoundDirector(s), w = createWorld(7, 1, { room: 'survive' });
    d.frame(w, ear, 1);
    expect(s.env).toBe('outdoor');
  });
  test('a hundred hits in one frame stay within the budget', () => {
    const s = new FakeSink(), d = new SoundDirector(s, seeded(2)), w = world();
    fire(d, w, Array.from({ length: 100 }, (_, i) => ev({ who: 4 + (i % 60), amount: 5, look: 8 })));
    expect(s.plays.length).toBeGreaterThan(0);
    expect(s.plays.length).toBeLessThanOrEqual(8);
    expect(d.limiter.dropped).toBeGreaterThan(90);
  });
  test('a cast beats a crowd of hits to the budget', () => {
    const s = new FakeSink(), d = new SoundDirector(s, seeded(2)), w = world();
    w.seats.castId[0] = 1; w.seats.castQueue[0] = 8; w.seats.castLen[0] = 1;
    fire(d, w, [...Array.from({ length: 40 }, (_, i) => ev({ who: 4 + i, amount: 5 })), ev({ kind: 'cast', who: 0, x: 0, y: 0, look: 8 })]);
    expect(s.plays[0].name.split(':')[0]).not.toBe('hit');
  });
  test('only your own queue blips; a banner is a stinger', () => {
    const s = new FakeSink(), d = new SoundDirector(s), w = world();
    fire(d, w, [ev({ kind: 'queue', who: 0, look: 8 }), ev({ kind: 'queue', who: 1, look: 8 }), ev({ kind: 'cast', who: -1, x: 0, y: 0, ev: EV.waveStart, text: 'Wave 3' })]);
    expect(s.count('queue:fire')).toBe(1);
    expect(s.count('stinger:wave')).toBe(1);
  });
  test('the academy horn sounds as the sim calls it, over the well\'s own burst', () => {
    const s = new FakeSink(), d = new SoundDirector(s), w = world();
    fire(d, w, [ev({ kind: 'burst', who: -1, amount: 1, ev: EV.wellDry, text: 'dry' }), ev({ kind: 'note', who: -1, amount: 2, ev: EV.horn })]);
    expect(s.count('horn')).toBe(1);
    expect(s.count('well:burst')).toBe(1);
  });
  test('interactions: a douse hisses, a shatter shatters, a death is a death', () => {
    const s = new FakeSink(), d = new SoundDirector(s), w = world();
    fire(d, w, [ev({ ev: EV.doused, text: 'Doused', amount: 3 }), ev({ kind: 'shatter' }), ev({ kind: 'fizzle', ev: EV.death, text: 'dies', look: 2, el: 8 }), ev({ kind: 'cancel', who: 0, text: 'Fire cancels Water', look: 8 })], 1);
    expect(s.count('shatter')).toBe(1);
    expect(s.count('death:')).toBe(1);
    expect(s.count('douse')).toBe(1);
    expect(s.count('cancel')).toBe(1);
  });
  test('a sound too far behind too much wall is not worth a voice', () => {
    const s = new FakeSink(), d = new SoundDirector(s), w = world();
    w.events = [ev({ x: 900, y: 0, amount: 5 })];
    d.afterStep(w, () => false);
    d.frame(w, { ...ear }, 1);
    expect(s.plays).toEqual([]);
  });

  test('a room switch fades what was sounding and forgets the old world', () => {
    const s = new FakeSink(), d = new SoundDirector(s), w = world();
    w.zones.type[0] = 6; w.zones.x[0] = 1; w.zones.life[0] = 300;
    for (let i = 1; i < 4; i++) { w.clock[0] = i * 10; w.events = []; d.afterStep(w, () => false); d.frame(w, ear, i / 60); }
    expect(s.live.size).toBe(1);
    w.clock[0] = 0; w.zones.type[0] = 0; w.events = [];
    d.afterStep(w, () => false);
    d.frame(w, ear, 1);
    expect(s.live.size).toBe(0);
  });
  describe('fire', () => {
    const quiet = () => createWorld(7, 1, { room: 'sanctum', dummies: false });
    const hear = (ear2: FireEar, w: World, s: number, from: number) => { let r = ear2.hear(w, ear, from); for (let t = 1; t <= s * 60; t++) r = ear2.hear(w, ear, from + t / 60); return r; };
    test('a body in flames swells in, dies away slowly, and is over', () => {
      const w = quiet(), e = new FireEar();
      expect(hear(e, w, 0.1, 0).bodies).toBeNull();
      w.bodies.burn[0] = 60; w.bodies.burnPool[0] = 20;
      const lit = hear(e, w, 0.8, 1).bodies!;
      expect(lit.gain).toBeGreaterThan(0.6);
      w.bodies.burn[0] = 0;
      const after = hear(e, w, 0.5, 1.8).bodies!;
      expect(after.gain).toBeGreaterThan(0.2);
      expect(after.gain).toBeLessThan(lit.gain);
      expect(hear(e, w, 4, 2.3).bodies).toBeNull();
    });
    test('the fire beside you is where the sound is, whatever burns far away', () => {
      const w = quiet(), e = new FireEar();
      floorDisc(w, 3, 0, 1, EL.fire);
      const alone = hear(e, w, 1, 0).ground!;
      floorDisc(w, 3, 26, 1, EL.fire);
      const both = hear(e, w, 2, 1).ground!;
      expect(Math.abs(both.y - alone.y)).toBeLessThan(5); // the plain middle of the two is 13 u off
      expect(both.gain).toBeGreaterThanOrEqual(alone.gain);
    });
    test("a burning cart or bale crackles; a spell's flash and a snuffed one don't", () => {
      const w = quiet(), e = new FireEar();
      kindle(w, 4, 0, 1, 1.5);
      expect(hear(e, w, 1, 0).ground).toBeNull();
      kindle(w, 4, 0, 1, 3600);
      expect(hear(e, w, 1, 1).ground!.gain).toBeGreaterThan(0.4);
      douseBlazes(w, 4, 0, 1);
      expect(hear(e, w, 5, 2).ground).toBeNull();
    });
  });
  test('a paused sim fades its loops, and they come back', () => {
    const s = new FakeSink(), d = new SoundDirector(s), w = world();
    w.zones.type[0] = 6; w.zones.life[0] = 9999;
    d.frame(w, ear, 0);
    expect(s.live.size).toBe(1);
    for (let i = 1; i <= 30; i++) d.frame(w, ear, i / 60); // the clock isn't moving
    expect(s.live.size).toBe(0);
    w.clock[0]++;
    d.frame(w, ear, 1);
    expect(s.live.size).toBe(1);
    expect(s.doubled).toEqual([]);
  });

  describe('rollback', () => {
    test('every remote cast is heard once: none lost, none doubled', () => {
      const r = online('earth,fire/force', 600);
      expect(r.truth).toBeGreaterThan(1);
      expect(r.sink.count('missile:')).toBe(r.truth);
      expect(r.a.world.clock[0]).toBeGreaterThan(500);
    });
    test('the same, with no lag at all: the replay path is not what makes it work', () => {
      const r = online('earth,fire/force', 600, 0);
      expect(r.sink.count('missile:')).toBe(r.truth);
    });
    test('a late channel starts sounding, and fades when it ends, with no stuck or doubled loop', () => {
      const r = online('arcane/force', 900);
      const chans = r.sink.started.filter((k) => k.startsWith('chan:1'));
      expect(chans.length).toBeGreaterThan(0);
      expect(r.sink.doubled).toEqual([]);
      // each one started was stopped, unless it's sounding right now
      for (const k of new Set(chans)) {
        const starts = r.sink.started.filter((x) => x === k).length, stops = r.sink.stopped.filter((x) => x === k).length;
        expect(starts - stops).toBe(r.sink.live.has(k) ? 1 : 0);
      }
    });
    test("a kit's held spell ends in its dying breath, once per time it stops", () => {
      useKit('fire', FIRE_KIT);
      try {
        const r = online('fire,fire,fire/force', 900);
        const stops = r.sink.stopped.filter((k) => k.startsWith('chan:1')).length;
        expect(stops).toBeGreaterThan(0);
        expect(r.sink.count('kit:stop')).toBe(stops);
        expect(r.sink.doubled).toEqual([]);
      } finally { useKit('fire', null); }
    });
    test('a replayed event that was already heard is not heard again', () => {
      const s = new FakeSink(), d = new SoundDirector(s), w = world();
      const hit = ev({ tick: 20, amount: 8, look: 8 });
      fire(d, w, [hit]);
      const before = s.plays.length;
      expect(before).toBe(1);
      w.events = [ev({ tick: 21, amount: 8, look: 8 })]; // the correction moved it a tick
      d.replayStep(w, 0);
      d.postRewind(w);
      d.frame(w, ear, 3);
      expect(s.plays.length).toBe(before);
    });
    test('a late event that never sounded is heard after the replay', () => {
      const s = new FakeSink(), d = new SoundDirector(s), w = world();
      w.clock[0] = 40;
      w.events = [ev({ tick: 30, kind: 'shatter' })];
      d.replayStep(w, 0);
      d.postRewind(w);
      d.frame(w, ear, 1);
      expect(s.count('shatter')).toBe(1);
    });
    test('your own events are never "late", and one older than the window is dropped', () => {
      const s = new FakeSink(), d = new SoundDirector(s), w = world();
      w.clock[0] = 400;
      w.events = [ev({ tick: 395, kind: 'shatter', who: 0 }), ev({ tick: 200, kind: 'shatter', who: 7 })];
      d.replayStep(w, 0);
      d.postRewind(w);
      d.frame(w, ear, 1);
      expect(s.plays).toEqual([]);
    });
  });

  test.each([
    ['arcane,arcane/ringheld', 'full:y-full-arcane'],
    ['earth,earth/force', 'full:rock'],
    ['earth,fire/force', 'full:rock'],
    ['earth,life/force', 'full:y-full-life'],
  ])('a full charge sounds once, after the rise and before the release: %s', (spell, full) => {
    const d = new SoundDirector(new FakeSink()), w = createWorld(7, 1, { room: 'sanctum' });
    const demo = parseDemo(spell)!, heard: string[] = [], rising = () => w.seats.phase[0] === PHASE.charge || w.seats.weaponArm[0] > 0;
    let loops = 0;
    d.onPlan = (name, looped) => { if (name) { heard.push(name); if (looped && /charge/.test(name)) loops++; } };
    for (let t = 0; t < 100; t++) {
      w.seats.runes.fill(5);
      const input = demoInput(w, t, 0, demo);
      step(w, [t >= 82 ? { ...input, buttons: 0 } : input, NO_INPUT, NO_INPUT, NO_INPUT]);
      if (heard.includes(full) && t < 82) expect(rising()).toBe(true);
      d.afterStep(w, () => true);
      d.frame(w, ear, t / 60);
    }
    expect(heard.filter(name => name === full)).toEqual([full]);
    expect(loops).toBe(1);
    expect(heard.findIndex(name => /charge/.test(name))).toBeLessThan(heard.indexOf(full));
    if (spell.startsWith('arcane')) expect(heard.findIndex((n) => n.startsWith('nova:arcane'))).toBeGreaterThan(heard.indexOf(full));
  });

  test('a real fight plays through the director without throwing, within its limits', () => {
    const s = new FakeSink(), d = new SoundDirector(s, seeded(1)), w = createWorld(7, 2, { room: 'sanctum', dummies: false }), demo = parseDemo('fire,fire/force')!;
    devWavesFromStart(w);
    for (let t = 0; t < 900; t++) {
      step(w, [demoInput(w, t, 0, demo), demoInput(w, t, 1, demo), NO_INPUT, NO_INPUT]);
      d.afterStep(w, (x) => x === 0);
      d.frame(w, ear, t / 60);
      expect(s.live.size).toBeLessThanOrEqual(10);
    }
    expect(s.plays.length).toBeGreaterThan(0);
  });
});

describe('danger to you is heard first', () => {
  const at = (w: World): Listener => ({ cx: w.bodies.x[0], cy: w.bodies.y[0], halfW: 20, earX: w.bodies.x[0], earY: w.bodies.y[0] });
  /** Two wizards, and `n` imps out of your reach that all wind up in the same step, imp k at target(k). */
  const windups = (n: number, target: (k: number) => number) => {
    const w = createWorld(7, 2, { room: 'survive', dummies: false }), s = new FakeSink(), d = new SoundDirector(s, seeded(3)), b = w.bodies;
    const ids = Array.from({ length: n }, (_, k) => spawnEnemy(w, ARCH.imp, b.x[0] + 8, b.y[0] + k * 0.1));
    w.events = [];
    d.afterStep(w, (seat) => seat === 0);
    ids.forEach((i, k) => { b.ai[i] = AI.windup; b.target[i] = target(k); });
    d.afterStep(w, (seat) => seat === 0); d.frame(w, at(w), 1);
    return s;
  };

  test('plays a warning at you though a crowd of others goes first, and dips the rest under it', () => {
    const s = windups(20, (k) => (k === 19 ? 0 : 1));
    expect(s.heard.filter((h) => h.name.startsWith('tell') && h.tier === TIER.you)).toHaveLength(1);
    expect(s.dips).toBe(1);
  });

  test('leaves the rest alone when nobody is after you', () => {
    const s = windups(6, () => 1);
    expect(s.heard.some((h) => h.tier === TIER.you)).toBe(false);
    expect(s.dips).toBe(0);
  });

  test('what you do and what happens to you is yours, though a friend\'s is not', () => {
    const w = createWorld(7, 2, { room: 'survive', dummies: false }), s = new FakeSink(), d = new SoundDirector(s, seeded(3));
    const down = (who: number): SimEvent => ({ tick: w.clock[0], kind: 'fizzle', ev: EV.downed, who, x: w.bodies.x[who], y: w.bodies.y[who] } as SimEvent);
    w.events = [down(1), down(0)];
    d.afterStep(w, (seat) => seat === 0); d.frame(w, at(w), 1);
    expect(s.heard.map((h) => h.tier).sort()).toEqual([TIER.near, TIER.you]);
  });

  test('a busy moment reaches the sounds that start in it', () => {
    const w = createWorld(7, 2, { room: 'survive', dummies: false }), b = w.bodies;
    const step = (before: number) => {
      const s = new FakeSink(), d = new SoundDirector(s, () => 0.5);
      d.afterStep(w, (seat) => seat === 0);
      for (let k = 0; k < before; k++) (d as unknown as { crowd: Crowd }).crowd.add(0.99);
      w.events = [{ tick: w.clock[0], kind: 'fizzle', ev: EV.downed, who: 1, x: b.x[0], y: b.y[0] } as SimEvent];
      d.afterStep(w, (seat) => seat === 0); d.frame(w, at(w), 1);
      w.events = [];
      return s.heard[0].gain;
    };
    w.events = [];
    expect(step(20) / step(0)).toBeCloseTo(MIX.floor[TIER.near]);
  });

  test('out of room, the least important goes first and never for something less important', () => {
    const v = (tier: Tier, gain: number, loop = false) => ({ tier, gain, loop });
    const mine = v(TIER.you, 0.1), loud = v(TIER.back, 0.9), quiet = v(TIER.back, 0.5), held = v(TIER.back, 0.01, true);
    expect(toDrop([mine, loud, quiet, held], TIER.back)).toBe(quiet);
    expect(toDrop([mine, held], TIER.near)).toBe('refuse');
    expect(toDrop([mine], TIER.you)).toBe(mine);
    expect(toDrop([held], TIER.you)).toBe(null);
  });

  test('turns down the crowd, never what is yours', () => {
    const c = new Crowd();
    expect(c.gain(TIER.back, 0)).toBe(1);
    for (let k = 0; k < 30; k++) c.add(0.01 * k);
    expect(c.gain(TIER.you, 0.3)).toBe(1);
    expect(c.gain(TIER.near, 0.3)).toBeCloseTo(MIX.floor[TIER.near]);
    expect(c.gain(TIER.back, 0.3)).toBeCloseTo(MIX.floor[TIER.back]);
    expect(c.gain(TIER.back, 0.3 + MIX.window)).toBe(1);
  });
});

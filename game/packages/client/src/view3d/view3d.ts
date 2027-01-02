/**
 * The 3D view (the port to 3D, docs/explorations/2026-11-25-port-3d-plan.md): implements GameView with a three.js
 * renderer on its own canvas, hosting the kit scene (kit-scene.ts), the game camera (camera3d.ts), the characters
 * (bodies.ts), the spell effects (spells3d.ts) and holes for hidden wizards (fade.ts).
 * A transparent 2D canvas sits over the 3D one for the HUD (hud3d.ts, in whole art pixels).
 *
 * The camera, the HUD and the effects place bodies with rollback corrections eased (drawnAt); the models get the
 * same correction (Bodies3D.update's nudge), so a body and what follows it stay together.
 */
import * as THREE from 'three';
import { folkSay } from '../captions';
import { nowSays } from '../art/face-look';
import '../world/dark-lights';
import { PLACES, challengeNow, hasTwist, tickOf, chiefOf, inLamps, taleEnded, ARCH, BTN, bonds, gateNow, inBarrow, inLobby, sledgeNow, courtBrute, wideFists, HOME, HOUR, ROOMS, dayHour, goingHome, homeLit, wayDark, onKeepersStone, isHarbor, yardFireCalled, yardFireLaid, flameOn, flameSite, gardenHere, crowdBodies, gateBody, isApart, KIND, MAX_BODIES, MAX_SEATS, PHASE, captionNow, folkBeat, yardLaid, nearestSeat, possessed, speakerAt, speakerBody, speakingFor, type OwnPlace, type Room, type RoomDef, yardNear, patientsHere, sinkOf, type World, wellFree, roadGuardLooks, markerOf, leadPhase, LEAD_PHASE, ORDERLY_LEAD, LEAD_GUARD, LEADERS, SIT, leadBody, silence, silenceClock, SILENCE, moment, pace, workAdd, firstFoe } from '@wizard-sim/sim';
import type { GameView } from '../game-view';
import type { SoundDirector } from '../audio/director';
import { proxyMat } from '../world/foliage';
import { TRUNK_U } from '../world/tall-trunk';
import { kitPiece, setupStage, spinKit, looseSpin } from '../world/kit-render';
import { followGround, GROUND_U, setGrassPushers, underfootAt } from '../world/kit-ground';
import { fallNear } from '../world/kit-fall';
import { currentAt } from '../world/kit-river';
import { snowLies } from '../world/snow';
import { GroundCache } from '../world/ground-cache';
import { WEATHER } from '../world/weather';
import { setWaterColours } from '../world/kit-water';
import { FarShaders, NEAR, edgeFrom } from './far-shaders';
import { Newcomers } from './newcomers';
import { DAWN_SUN, SCENE_HOUR, SCENE_HOURS, isDawn, setHour, setUnder } from '../world/hours';
import { applyMood, hazeAt, setHours, sweepHaze, LAMP_COLOR, MOOD, MOOD_U, nightK, MOODS, SCENE_MOOD, sunAt, type Mood } from '../world/mood';
import { bakeContact, bakeLamps, noContact, primeBakes, useContact, type Crown } from '../world/lamp-bake';
import { LifeSource, syncInfirmary, wellArrow } from './infirmary';
import { Cuttings } from './cuttings';
import { GroundArrow } from './ground-arrow';
import { HopMark } from './hop-mark';
import { SunkRings } from './sunk-ring';
import { SurviveView } from './survive';
import { VineArms } from './vine-arms';
import { VineKnots } from './vine-knots';
import { RoadView } from './road';
import { syncRoadOut } from './road-out';
import { WestLamps, lampsOut } from './west-lamps';
import { WayCracks } from './way-cracks';
import { AnimalsView } from './animals';
import { WildlifeView } from './wildlife';
import { StoryThings } from './story-things';
import { WagonsView } from './wagons';
import { BendLeak } from './bend-leak';
import { BendLook } from './bend-look';
import { DrumView } from './drum';
import { BasinView } from './basin';
import { FlameView, flameBodyFx } from './flame';
import { IceView, iceBodyFx } from './ice';
import { WadeView } from './wade';
import { SnowTracks, takesTracks, type Walker } from '../world/snow-tracks';
import { SpellMarks, takesMarks } from '../world/spell-marks';
import { MarksFromSim } from './spell-marks';
import { EnemyMagicView } from './enemy-magic';
import { HarborView } from './harbor';
import { HarborLook } from './harbor-look';
import { RingLook } from './ring-look';
import { CourtRingView, ringBodyFx } from './court-ring';
import { HomeLook, HomeView, homeBodyFx } from './homecoming';
import { FightLook, fightBodyFx } from './fight-look';
import { HarborRockView } from './harbor-rock';
import { QuarryLook } from './quarry-look';
import { QuarryView } from './quarry';
import { FloesView, floeBodyFx } from './harbor-floes';
import { StormSea } from './storm-sea';
import { harborBodyFx, loadHarborFolk } from './harbor-folk';
import { Pitchforks } from './pitchforks';
import { VillagerDoors, VillagerGift, VillagerThings, upTree, villagerBodyFx } from './villagers';
import { quayBodyFx } from './quay-goblins';
import { SnowView } from './snow';
import { YardFireView, yardFireBodyFx } from './yard-fire';
import { CampfireView } from './campfire';
import { WatchFiresView } from './watch-fires';
import { CampLook } from './camp-look';
import { NightCampView } from './night-camp';
import { ShadesView, hasShades } from './shades';
import { castsNow } from './lamp-shade';
import { TownLamps, townLamps } from './town-lamps';
import { PostView } from './post';
import { SetPieceView } from './set-piece';
import { MineView } from './mine';
import { TwistView } from './twists';
import { GangView, gangBodyFx } from './gang';
import { WarDrums, hasDrum } from './war-drums';
import { FurrowFoes, hasFurrowFoe } from './furrow-foes';
import { ChairView, chairBodyFx, forkUp, strikesFork } from './chair';
import { RickView } from './rick';
import { HurlView } from './hurl';
import { CarriedView, carriedBodyFx } from './carried';
import { furrowBodyFx } from './furrow-fx';
import { BondsView } from './bonds';
import { DeadRise } from './dead-rise';
import { GraveMagic } from './grave-magic';
import { BarrowView } from './barrow';
import { CARRIED } from './fx/lights';
import { PlaceView, lookOf, moodOf } from './places';
import { IndoorLight, indoorWay, lightRoom, wizardsLight, type IndoorWay } from './indoor-light';
import { LobbyView, heldInHall } from './lobby';
import { onBed } from './den';
import { lordAt } from './lord-moves';
import { Stories } from './stories';
import { highwaymanBodyFx } from './highwayman-moves';
import { pikeBodyFx } from './pike-moves';
import { Stillness, between } from './stillness';
import { CarterCart } from './carter-cart';
import { HunterTree } from './hunter-tree';
import { OldGateView } from './old-gate';
import { WoodLight } from './wood-light';
import { WoodMist, inOldWood } from './wood-mist';
import { landName } from '../world/land-look';
import { TorchbearersView, anyTorchbearer, torchbearerBodyFx } from './torchbearers';
import { BoutView, GateShield, boutBodyFx, gateBodyFx, loadGate } from './bout';
import { OldSoldierView } from './old-soldier';
import { loadYard } from './yard-models';
import { OrderlyView } from './orderly';
import { CourtLook, TeachView } from './teaching';
import { WalkLook, foeBelow, oxBelow } from './walk-look';
import { BatteryView } from './battery';
import { campBodyFx } from './camp';
import { PatientsView, oldSoldierHere, patientBodyFx } from './patients';
import { wayfarerBodyFx, wayfarerSeat } from './wayside';
import { lawnSoldierFx } from './lawn-soldier';
import { HEAD } from '../captions';
import { Townsfolk } from './townsfolk';
import { GuideView, guideBodyFx } from './guide';
import { GardenView, gardenBodyFx } from './garden';
import { GateFightView, gateFightFx } from './gate-fight';
import { setStreetLamps } from '../world/kit-lights';
import { WIND } from '../world/weather';
import { offLimbs, Pick, uprightOf, type Limb } from './body-pick';
import { Camera3D } from './camera3d';
import { MomentView, momentBodyFx } from './moment-view';
import { Lookout } from './lookout';
import { BatteryLead, leadTo } from './battery-lead';
import { FlameLead } from './flame-lead';
import { Fader, MAX_FOES, MAX_FOLK, type Shown } from './fade';
import { FriendLook } from './friend-look';
import { bodyHeight, onTop } from './hud-marks';
import { coming } from '../edge-marks-core';
import { KitScene, sceneOf } from './kit-scene';
import { isLand } from '../scenario-list';
import { freeze } from './kit-batch';
import { sceneX, sceneZ, setSceneOrigin, simX, simY } from './scene-map';
import { model } from '../art/model-pose';
import { Bodies3D, leaping } from './bodies';
import { foeModels } from './bodies-track';
import { foesAhead } from './foes-ahead';
import { Dashes } from './dash';
import { Corrections } from './corrections';
import { Spells3D } from './spells3d';
import { type FxStage, lightsOf, picturesIn, setGrade } from './fx/stage';
import { WearyLook } from './weary-look';
import { Hud3D } from './hud3d';
import { onOption, opt, optNum, optOn, setOpt } from '../dev-options';
import { lastInfusionTakes } from '../audio/recipes';
import { prof } from '../profiler';
import { loadLines, loadTiming } from '../load-timing';
import { nextTask, painted } from '../slices';
import { censusOf, DrawCount, tag, type Census } from '../census';
import { CostSwitches } from '../cost-switches';

export interface View3DOptions {
  /** Draw the kit's fitted models and textures (false: its greybox placeholders, quick to load). */
  art?: boolean;
  /** Keep the frame after it's shown (headless screenshots read the canvas). */
  preserve?: boolean;
  /** Hold the picture back while a new scene's shaders compile (FxStage.hold; the game, behind its loading screen). */
  hold?: boolean;
  /** Never render (draw still updates everything else): a netcode check on a machine with no GPU (?norender=1). */
  noRender?: boolean;
}

let glow: THREE.CanvasTexture | null = null;
/** s a staff tip's flare takes to die as the silence starts, and to fade again when it comes back. */
const TIP_GUTTER_S = 0.3, TIP_BACK_S = 0.5;

/** Instances of a flat quad that always face the camera, as sprites do. */
function facing<M extends THREE.Material>(m: M): M {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      mvPosition.xy += position.xy; gl_Position = projectionMatrix * mvPosition;`);
  };
  m.customProgramCacheKey = () => 'facing';
  return m;
}
/** A soft round glow (white, fading out), for a lit lamp's head. */
function glowTex(): THREE.CanvasTexture {
  if (glow) return glow;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.1, 'rgba(255,255,255,0.5)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.12)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.03)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return (glow = new THREE.CanvasTexture(c));
}

/** A wizard's drawn height (u): bodies.ts, 17/16 of the model's 2.54 u. */
const WIZ_H = 2.7;

/** How much of the night's strength (lights.ts NIGHT_LIGHT) a spell's light has in a place indoors that is dark but for its lamps. */
const INDOOR_DARK = 0.65;
const SNAP_X = new THREE.Vector3(), SNAP_Y = new THREE.Vector3(), SNAP_Z = new THREE.Vector3(), SNAP_T = new THREE.Vector3();
/** The yard's young one, while he is the guard who fetches you (guide.ts). */
const YOUNG_SOLDIER = 'young-soldier', SLING_SOLDIER = 'sling-soldier';

/** u: a body whose middle is further than this from the cursor's ray can't be under it, a brute with its arms up included. */
const PICK_REACH = 3.2;
/** u that a wizard's hat and robe stand out past the limbs under them. */
const CLOTH = 0.2;
const PICK_FOOT = new THREE.Vector3(), PICK_MID = new THREE.Vector3(), PICK_A = new THREE.Vector3(), PICK_B = new THREE.Vector3();

/** u the view is from the wizard when it jumps there instead of gliding. */
const JUMPS = 25;
/** Where the HUD is told a body is that can't be seen: it marks nothing there. */
const NOWHERE: [number, number] = [NaN, NaN];

export class View3D implements GameView {
  readonly renderer: THREE.WebGLRenderer;
  /** The 2D canvas over the 3D one, for the HUD (transparent, takes no pointer events). */
  readonly hudCanvas = document.createElement('canvas');
  readonly scene = new THREE.Scene();
  readonly kit = new KitScene();
  readonly camera: Camera3D;
  /** The camera's pull-out at lookouts, on trial (?lookout=). */
  private lookout = new Lookout();
  /** The camera's lead north at the battery's turrets. */
  private batteryLead = new BatteryLead();
  private flameLead = new FlameLead();
  private harborLook = new HarborLook();
  private quarryLook = new QuarryLook();
  private ringLook = new RingLook();
  private campLook = new CampLook();
  private fightLook = new FightLook();
  private courtLook = new CourtLook();
  readonly walkLook = new WalkLook();
  friendLook = new FriendLook();
  private homeLook = new HomeLook();
  /** The way back to the graduation court (view3d/homecoming.ts). */
  private home: HomeView | null = null;
  readonly sun: THREE.DirectionalLight;
  readonly fader: Fader = new Fader([]);
  readonly bodies: Bodies3D;
  /** The scenery people (townsfolk.ts): client only, by the clock, the yard's soldiers by the drum too. */
  readonly folk: Townsfolk;
  /** The road's thorns, made the first time a world with them is drawn (view3d/road.ts). */
  private road: RoadView | null = null;
  /** The practice drum's pieces, made the first time a drum world is drawn (view3d/drum.ts). */
  private drum: DrumView | null = null;
  /** The ward line's heaps, made the first time a flame world is drawn (view3d/flame.ts). */
  private flame: FlameView | null = null;
  /** The grey ice room's bay, made with the room (view3d/ice.ts). */
  private ice: IceView | null = null;
  private wade: WadeView | null = null;
  private snowTracks: SnowTracks | null = null;
  /** What spells leave on open country (null till a land has had any). */
  private marks: MarksFromSim | null = null;
  /** Goblins' glass and portals (view3d/enemy-magic.ts), made with a world that can have them. */
  private magic: EnemyMagicView | null = null;
  /** The dry basin's well, cart and water (view3d/basin.ts), made with a world that has it. */
  private basin: BasinView | null = null;
  private torchbearers: TorchbearersView | null = null;
  private bout: BoutView | null = null;
  private gateShield: GateShield | null = null;
  /** The yard's old soldier (view3d/old-soldier.ts). */
  private bram: OldSoldierView | null = null;
  private yardFire: YardFireView | null = null;
  /** The goblin camp's fire in the wilds (view3d/campfire.ts). */
  private campfire: CampfireView | null = null;
  private watchFires: WatchFiresView | null = null;
  /** The camp the party makes for the night (view3d/night-camp.ts). */
  private nightCamp: NightCampView | null = null;
  private villagerDoors: VillagerDoors | null = null;
  private villagerGift: VillagerGift | null = null;
  private pitchforks: Pitchforks | null = null;
  private villagerThings: VillagerThings | null = null;
  /** The shadow town's lamps on the trip (view3d/town-lamps.ts). */
  private townLamps: TownLamps | null = null;
  private animals: AnimalsView | null = null;
  private wildlife: WildlifeView | null = null;
  private storyThings: StoryThings | null = null;
  private shades: ShadesView | null = null;
  private warDrums: WarDrums | null = null;
  private twists: TwistView | null = null;
  private gang: GangView | null = null;
  private post: PostView | null = null;
  private piece: SetPieceView | null = null;
  private mine?: MineView;
  private under: 'dark' | 'night' | null = null;
  private furrowFoes: FurrowFoes | null = null;
  private readonly hurls = new HurlView();
  private carried: CarriedView | null = null;
  private chair: ChairView | null = null;
  private rick: RickView | null = null;
  private bonds: BondsView | null = null; private graveMagic: GraveMagic | null = null; private deadRise: DeadRise | null = null;
  /** When each of the dead last took a wound for the one who holds it up, in ticks. */
  private readonly wounds = new Map<number, { by: number; tick: number }>();
  private foesAsked = -1e6;
  private oldGate: OldGateView | null = null;
  private barrow: BarrowView | null = null;
  private indoorLight: IndoorLight | null = null;
  /** The way of ?indoorlight= the drawn world is lit by, if it is. */
  private indoors: IndoorWay | undefined;
  /** The fight's own place that is drawn instead of the land, if it has one (places.ts), and the one the land being loaded is for. */
  private look: OwnPlace | undefined; private wanted: World | null = null;
  private places: PlaceView | null = null;
  private lobby: LobbyView | null = null;
  /** The land stories, each with what it draws (view3d/stories/). */
  private readonly stories: Stories;
  private carterCart: CarterCart | null = null;
  private hunterTree: HunterTree | null = null;
  /** The mist between the trunks of an old wood on the trip (view3d/wood-mist.ts). */
  private woodMist: WoodMist | null = null;
  /** The sun through its crowns (view3d/wood-light.ts). */
  private woodLight: WoodLight | null = null;
  private harbor: HarborView | null = null;
  /** The west road's lamps and the violet light at its gate (view3d/west-lamps.ts). */
  private west: WestLamps | null = null;
  /** The violet cracks along the way from there to the court (view3d/way-cracks.ts). */
  private cracks: WayCracks | null = null;
  /** The haul road's wagons (view3d/wagons.ts). */
  private wagons: WagonsView | null = null;
  /** The view up the cut to the bend (view3d/bend-look.ts). */
  readonly bendLook = new BendLook();
  /** The water out of the trough at the bend (view3d/bend-leak.ts). */
  private leak: BendLeak | null = null;
  private harborRock: HarborRockView | null = null;
  private quarry: QuarryView | null = null;
  private life: LifeSource | null = null;
  private courtRing: CourtRingView | null = null;
  private floes: FloesView | null = null;
  private stormSea: StormSea | null = null;
  private snow: SnowView | null = null;
  private orderly: OrderlyView | null = null;
  private guide: GuideView | null = null;
  private garden: GardenView | null = null;
  private gateFight: GateFightView | null = null;
  private patients: PatientsView | null = null;
  private sunk: SunkRings | null = null;
  /** Survive's altars and portals, made the first time a run is drawn. */
  private survive: SurviveView | null = null;
  private teaching: TeachView | null = null;
  /** A battery set into the scene: its heads, circles, stakes and feed lines (battery.ts). */
  private readonly batteryView: BatteryView;
  readonly spells: Spells3D;
  /** The rune HUD and the marks over the world, on hudCanvas. */
  readonly hud: Hud3D;
  /** The floors' colour baked round the camera (world/ground-cache.ts); ?groundbake=0 turns it off. */
  readonly ground = new GroundCache();
  /** The scene's hour (world/mood.ts), set when a scene loads and by ?mood=. */
  mood: Mood = MOODS.day;
  /** The hour whose light is on the scene (world/hours.ts), in a scene whose hours go by; undefined: its mood as it was set. */
  private hour: number | undefined;
  /** The night's lamp light (world/lamp-bake.ts) and the glow at each lamp's head. */
  private lampMap: THREE.WebGLRenderTarget | null = null;
  /** The scene's heights from above, while the mood has contact shade (lamp-bake.ts bakeHeights). */
  private heightMap: THREE.WebGLRenderTarget | null = null;
  /** The same with the leaf shade of the morning's sun, in a scene whose hours go by. */
  private dawnMap: THREE.WebGLRenderTarget | null = null;
  private lampGlow = new THREE.Group();
  /** Of those, the lamps that go out and light again on the way back (sim homecoming.ts HOME.lamps). */
  private wayGlow = new THREE.Group();
  /** The glows of a scene whose hours go by, drawn in one go and turned to the camera like sprites. */
  private readonly glowMat = facing(new THREE.MeshBasicMaterial({ map: glowTex(), color: new THREE.Color(LAMP_COLOR).multiplyScalar(2.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  private readonly glowQuad = new THREE.PlaneGeometry(2.4, 2.4);
  /** The armillary's silence: whether the lamps are out for it, and until when (s) the soldiers look its way. */
  private lampsOut = false;
  private watchUntil = 0;
  /** A flare on each staff's tip that gutters as the silence starts and comes back as it ends, and by night the light they carry. */
  private tips: THREE.Sprite[] = [];
  /** The light each wizard carries at night, one a seat (in the scene only while the mood has one). */
  private carry: THREE.PointLight[] = [];
  private shadowAsk = 4096;
  private heard: SoundDirector | null = null;
  get sound(): SoundDirector | null { return this.heard; }
  /** The sound it drives, which asks it what lies under a wizard's feet. */
  set sound(s: SoundDirector | null) {
    this.heard = s;
    if (s) s.current = (x, y) => currentAt(sceneX(x), sceneZ(y));
    if (s) s.fall = (x, y) => { const f = fallNear(sceneX(x), sceneZ(y)); return f && { x: simX(f.x), y: simY(f.z), which: f.which, drop: f.drop }; };
    if (s) s.country = (x, y) => (this.kit.ready && inOldWood(this.kit.data, sceneX(x), sceneZ(y)) ? 'old wood' : landName() === 'pass' ? 'pass' : undefined);
    if (s) s.underfoot = (x, y) => { const X = sceneX(x), Z = sceneZ(y); return snowLies(X, Z) ? 'snow' : underfootAt(X, Z, this.kit.levelAt(X, Z)); };
  }
  isLocal: (seat: number) => boolean = () => true;
  catchUp = true;
  readonly caught = { missiles: 0, channels: 0, casts: 0 };
  /** True once the scene is built and drawn once. */
  ready = false;
  private localSeat = 0;
  private prevX = new Float64Array(MAX_BODIES);
  private prevY = new Float64Array(MAX_BODIES);
  private prevKind = new Uint8Array(MAX_BODIES);
  private wellArrow: GroundArrow | null = null;
  private hopMark: HopMark | null = null;
  /** The vine knots there are to cut, and what flies off them (vine-knots.ts, cuttings.ts). */
  private knots: VineKnots | null = null;
  private arms: VineArms | null = null;
  private cuttings: Cuttings | null = null;
  /** The rollback correction still to ease out, per body (sim u): what drawnAt adds, shared with the models. */
  private readonly smooth = new Corrections();
  private lastDraw = 0;
  /** ms the world has stood still in moments (sim moment.ts), which its clocks here leave out. */
  private stood = 0;
  private momentView: MomentView | null = null;
  private def: RoomDef | null = null;
  private bufSize = new THREE.Vector2();
  /** The F7 panel's hide and off switches (cost-switches.ts), in force during render(). */
  readonly switches: CostSwitches;
  /** The last frame's render time (ms) and renderer.info. */
  renderMs = 0;
  info = { calls: 0, triangles: 0 };

  constructor(private readonly host: HTMLElement, private opts: View3DOptions = {}) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: !!opts.preserve, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.info.autoReset = false;   // reset once a frame: the effects stage renders in several passes
    const c = this.renderer.domElement;
    c.style.cssText = 'position:absolute;inset:0;display:block;width:100%;height:100%';
    this.hudCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    c.classList.add('world');
    host.append(c, this.hudCanvas);
    this.scene.matrixAutoUpdate = false;   // it never moves: the kit stays frozen (kit-batch.ts freeze)
    this.sun = setupStage(this.renderer, this.scene);
    // three calls these round each render of the scene, whatever the camera, before it walks it: what nobody sees is
    // left out for that render, and the plants' shadow lobes are there for the shadow pass alone. why: code/2026-12-19-cull-map-squares
    this.scene.onBeforeRender = (_r, _s, cam) => {
      this.kit.batch?.cull(cam, this.casting());
      if (!this.scene.overrideMaterial) proxyMat.visible = false;   // (a bake draws the lobes as the plants' bulk: world/lamp-bake.ts)
    };
    this.scene.onAfterRender = () => { this.kit.batch?.uncull(); proxyMat.visible = true; };
    const shadows = this.renderer.shadowMap as unknown as { render(...a: unknown[]): void }, castAll = shadows.render;
    shadows.render = (...a) => { const was = proxyMat.visible; proxyMat.visible = true; castAll.apply(shadows, a); proxyMat.visible = was; };
    this.camera = new Camera3D(this.kit);
    this.scene.add(this.kit.root);
    this.bodies = new Bodies3D(this.scene);
    this.camera.pickBody = (w, ray, groundAt, but, square) => this.pickBody(w, ray, groundAt, but, square);
    this.camera.missBody = (w, i, ray) => (this.spells.weather.hides(w, i) ? Infinity : possessed(w, i) ? offLimbs(ray, (limb) => this.batteryView.flower(w, i, limb)) : offLimbs(ray, (limb) => { this.bodies.limbs(i, 0, limb); }) - CLOTH);
    // a Heavy landing jolts the view along its line (hitstop.ts); a re-simulated step's stop isn't kicked twice
    let kicked = -1;
    this.bodies.stops.onStop = (s) => {
      const size = s.heavy ? 0.22 : this.isLocal(s.who) ? s.kick ?? 0 : 0;
      if (s.at <= kicked || !size) return;
      kicked = s.at;
      this.camera.kick(sceneX(s.dx) - sceneX(0), sceneZ(s.dy) - sceneZ(0), size);
    };
    this.folk = new Townsfolk(this.scene);
    this.spells = new Spells3D(this.scene, (x, z) => this.kit.heightAt(x, z));
    this.spells.nudge = this.dash;
    this.batteryView = new BatteryView(this.scene, this.spells.stage.scene);
    this.stories = new Stories({
      scene: this.scene, fx: this.spells.stage.scene, through: this.spells.stage.through, renderer: this.renderer, bodies: this.bodies, kit: this.kit, camera: this.camera,
      glow: this.spells.lights.glow, later: (m) => this.spells.pieces.later(m),
    });
    this.spells.fedAt = (w, s) => this.batteryView.fed01(w, s);
    this.spells.infusion.demo = optNum('infusion');
    this.spells.infusion.onDemo = () => this.sound?.infuse(0);
    this.spells.stage.hold = !!opts.hold;
    // A card that can only draw to half floats gets no picture at all from the small format.
    this.spells.stage.compact = optOn('smallfloats') && this.renderer.extensions.has('EXT_color_buffer_float');
    this.hud = new Hud3D(this.hudCanvas);
    this.hud.isLocal = (s) => this.isLocal(s);
    this.lampGlow.name = 'lamp-glow';
    freeze(this.lampGlow); this.scene.add(this.lampGlow);
    for (let s = 0; s < MAX_SEATS; s++) this.carry.push(tag(new THREE.PointLight(0xffc890, 0, 1, 2), 'lamps'));
    // the profiler's categories (census.ts) for what isn't the kit scene
    for (const c of this.scene.children) if ((c as THREE.Light).isLight || c === this.sun.target) tag(c, 'lamps');
    tag(this.lampGlow, 'lamps'); tag(this.bodies.group, 'bodies'); tag(this.folk.group, 'bodies'); tag(this.batteryView.group, 'props');
    tag(this.spells.lightRoot, 'effects'); tag(this.spells.stage.scene, 'effects'); tag(this.spells.stage.distort, 'effects');
    // the sun and the sky's light light everything: hiding lamps leaves them
    for (const c of this.scene.children) if (((c as THREE.Light).isLight && !(c as THREE.PointLight).isPointLight) || c === this.sun.target) c.userData.keep = true;
    // each pass is put back only if it is still as its switch left it: a setting changed meanwhile wins
    let was = { groundbake: null as string | null, msaa: 4, pr: 1 };
    this.switches = new CostSwitches(() => [this.scene, this.spells.stage.scene, this.spells.stage.distort], {
      shadows: (off) => { this.renderer.shadowMap.autoUpdate = !off; },
      effects: (off) => { this.spells.stage.noEffects = off; },
      groundbake: (off) => { if (off) { was = { ...was, groundbake: opt('groundbake') }; setOpt('groundbake', '0', false); } else if (opt('groundbake') === '0') setOpt('groundbake', was.groundbake, false); },
      msaa: (off) => { if (off) { was = { ...was, msaa: this.spells.stage.samples }; this.spells.stage.samples = 0; } else if (this.spells.stage.samples === 0) this.spells.stage.samples = was.msaa; },
      scale: (off) => { if (off) { was = { ...was, pr: this.renderer.getPixelRatio() }; this.renderer.setPixelRatio(was.pr / 2); } else if (this.renderer.getPixelRatio() === was.pr / 2) this.renderer.setPixelRatio(was.pr); },
    });
    onOption('grade', () => { this.setGrade(); this.hour = undefined; });
    for (const k of ['mood', 'nightlevel', 'lamps', 'carry', 'moonshadow'] as const) onOption(k, () => { if (this.kit.name) { this.setMood(); this.spells.stage.rewarm(); } });
  }

  /** The sun, if its shadow map is redrawn in the next render; a map left as it was must keep the matrices it was drawn with. */
  private casting(): THREE.DirectionalLight | null {
    const m = this.renderer.shadowMap;
    return m.enabled && (m.autoUpdate || m.needsUpdate) ? this.sun : null;
  }

  /** The scenes' nodes by category (census.ts): what the F7 census tab and scripts/frame-cost.mjs count. */
  census(): Census {
    // as a render from here walks it: the map squares out of sight left out (kit-batch.ts cull)
    this.kit.batch?.cull(this.camera.cam, this.casting());
    try { return censusOf([this.scene, this.spells.stage.scene]); } finally { this.kit.batch?.uncull(); }
  }

  private draws: DrawCount | null = null;
  /** The frame's draws by category (census.ts), hooked into the renderer at the first ask. */
  get drawCount(): DrawCount { return (this.draws ??= new DrawCount(this.renderer, [this.scene, this.spells.stage.scene, this.spells.stage.distort])); }

  /** The yard's scenery people who are elsewhere now: the young one, while he leads you in. */
  private gone(w: World): string[] {
    const out: string[] = [];
    if (w.guide && leadPhase(w, LEAD_GUARD) !== LEAD_PHASE.off) out.push(YOUNG_SOLDIER);
    if (yardFireCalled(w)) out.push(YOUNG_SOLDIER, SLING_SOLDIER);   // Bram is alone with the fire
    return out;
  }

  /** The armillary's silence as seen: every street lamp out for it, and where the yard's soldiers look (undefined: not). */
  private hush(w: World, now: number, ground: (x: number, y: number) => THREE.Vector3): THREE.Vector3 | undefined {
    const out = silence(w) === 1;
    if (out) this.watchUntil = now + 2.5;
    WIND.held = out;
    const dark = out || lampsOut(w);   // (and the west road's, once the last of them is out)
    if (dark !== this.lampsOut) {
      this.lampsOut = dark;
      setStreetLamps(!dark);
    }
    const way = wayDark(w) || goingHome(w), lit = out || (dark && !(MOOD.hours && way)) ? 0 : this.mood.lamps * MOOD.lampK;   // (the way back's lamps light whether or not the street's are back)
    MOOD_U.mdLampOn.value = lit; MOOD_U.mdStreet.value = dark ? 0 : 1; MOOD_U.mdWayLit.value = way ? homeLit(w, 0.7) : HOME.lamps.length;
    this.lampGlow.visible = lit > 0 && !dark; this.wayGlow.visible = lit > 0 && !way;   // (those of the way back are drawn by homecoming.ts from then on)
    if (MOOD.hours) this.glowMat.opacity = Math.min(1, lit);
    this.flareTips(silenceClock(w));
    const m = now < this.watchUntil ? markerOf(w.def, 'court--armillary') : undefined;
    return m && ground(m.x, m.y);
  }

  /** Whoever says the line this screen shows, as the fader takes a wizard; undefined while they are far off the view. */
  private speaker(w: World, alpha: number, ground: (x: number, y: number) => THREE.Vector3): { x: number; y: number; z: number; h: number } | undefined {
    const folk = this.localSeat >= 0 ? folkSay(w, [this.localSeat]) : undefined;
    if (folk) return folk.body >= 0 ? this.inView(this.drawnAt(w, folk.body, alpha), ground) : undefined;
    const by = w.talk && this.localSeat >= 0 ? captionNow(w, [this.localSeat])?.by : undefined;
    if (!by) return undefined;
    const i = speakerBody(w, by);
    return this.inView(i >= 0 ? this.drawnAt(w, i, alpha) : speakerAt(w, by, Math.max(0, speakingFor(w, by))), ground);
  }

  /** Whoever leads the way (sim guide.ts), as the fader takes a wizard; undefined with nobody leading near the view. One at most: each is done before the next sets off, and if not, the first in view. */
  private leader(w: World, alpha: number, ground: (x: number, y: number) => THREE.Vector3): { x: number; y: number; z: number; h: number } | undefined {
    for (let n = 0; n < LEADERS.length; n++) {
      const i = leadBody(w, n), phase = leadPhase(w, n);
      const t = i >= 0 && (phase === LEAD_PHASE.lead || phase === LEAD_PHASE.back) ? this.inView(this.drawnAt(w, i, alpha), ground) : undefined;
      if (t) return t;
    }
    return undefined;
  }

  /** The infirmary's walking hurt while they limp up and stand round a wizard (sim camp.ts), as one tall enough for the fader's hole to take in all three; undefined with none about or far off the view. */
  private crowd(w: World, alpha: number, ground: (x: number, y: number) => THREE.Vector3): { x: number; y: number; z: number; h: number } | undefined {
    const at = crowdBodies(w).map((i) => this.drawnAt(w, i, alpha));
    if (!at.length) return undefined;
    const x = at.reduce((n, p) => n + p[0], 0) / at.length, y = at.reduce((n, p) => n + p[1], 0) / at.length;
    const t = this.inView([x, y], ground);
    return t && { ...t, h: HEAD + Math.max(...at.map((p) => Math.hypot(p[0] - x, p[1] - y))) };
  }

  /** The enemies in view who are after somebody, as the fader takes them: the nearest to the view's middle, MAX_FOES at most. Those who lie in wait stay hidden, and the king on top of his barrow hides behind nothing. */
  private hiddenFoes(w: World, alpha: number, ground: (x: number, y: number) => THREE.Vector3): Shown[] {
    const out: { d: number; t: Shown }[] = [], c = this.camera.target;
    for (let i = firstFoe(w); i < w.bodies.kind.length; i++) {
      if (w.bodies.kind[i] !== KIND.enemy || w.bodies.hp[i] <= 0) continue;
      const at = this.drawnAt(w, i, alpha), d = Math.hypot(sceneX(at[0]) - c.x, sceneZ(at[1]) - c.z);
      if (d > this.camera.span() || !coming(w, i, () => true) || (w.bodies.arch[i] === ARCH.king && onTop(w, true))) continue;
      const p = ground(at[0], at[1]);
      out.push({ d, t: { x: p.x, y: p.y, z: p.z, h: bodyHeight(w, i) } });
    }
    return out.sort((a, b) => a.d - b.d).slice(0, MAX_FOES).map((f) => f.t);
  }

  /** The villagers and soldiers in view, whom trees go out of the way for: the nearest to the view's middle, MAX_FOLK at most. Not one who has climbed a tree. */
  private folkBehind(w: World, alpha: number, ground: (x: number, y: number) => THREE.Vector3): Shown[] {
    const out: { d: number; t: Shown }[] = [], c = this.camera.target;
    for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) {
      if (w.bodies.kind[i] !== KIND.ally || w.bodies.hp[i] <= 0 || upTree(w, i) > 0) continue;
      const at = this.drawnAt(w, i, alpha), d = Math.hypot(sceneX(at[0]) - c.x, sceneZ(at[1]) - c.z);
      if (d > this.camera.span()) continue;
      const p = ground(at[0], at[1]);
      out.push({ d, t: { x: p.x, y: p.y, z: p.z, h: bodyHeight(w, i) } });
    }
    return out.sort((a, b) => a.d - b.d).slice(0, MAX_FOLK).map((f) => f.t);
  }

  /** A person at sim (x, y) as the fader takes a wizard, or undefined far off the view. */
  private inView(at: readonly [number, number] | undefined, ground: (x: number, y: number) => THREE.Vector3): { x: number; y: number; z: number; h: number } | undefined {
    if (!at) return undefined;
    const p = ground(at[0], at[1]), t = this.camera.target;
    return Math.hypot(p.x - t.x, p.z - t.z) < this.camera.span() ? { x: p.x, y: p.y, z: p.z, h: HEAD } : undefined;
  }

  /** By night outdoors the wizards carry a light of the spells' pool, but not in the opening, whose dark way home is lit lamp by lamp. */
  private get carries(): boolean { return this.spells.lights.dark > 0 && this.kit.name !== 'opening' && !(this.mood.carry > 0) && MOOD.carryK > 0; }

  /** `s`: since the silence began (sim silenceClock). */
  private flareTips(s: number | null): void {
    const out = s !== null && s >= 0 && s < TIP_GUTTER_S, back = s !== null && s >= SILENCE.for && s < SILENCE.for + TIP_BACK_S;
    // (and by night the light they carry sits there, small and steady)
    const night = !out && !back && this.carries ? this.spells.lights.dark : 0;
    if (!out && !back && !night) { for (const t of this.tips) t.visible = false; return; }
    const level = night ? 0.85 * night : out ? (1 - s! / TIP_GUTTER_S) * (Math.sin(s! * 70) > -0.3 ? 1 : 0.3) : 1 - (s! - SILENCE.for) / TIP_BACK_S;
    for (let i = 0; i < MAX_SEATS; i++) {
      const at = this.bodies.staffTip(i);
      let t = this.tips[i];
      if (!at) { if (t) t.visible = false; continue; }
      if (!t) {
        t = this.tips[i] = tag(new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xbfa8ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })), 'effects');
        this.scene.add(t);
      }
      t.visible = true;
      t.position.copy(at); if (night) t.position.y -= 0.15;
      t.scale.setScalar(night ? 1.3 : 2.2); t.material.color.setHex(night ? CARRIED.color : 0xbfa8ff);
      t.material.opacity = level;
    }
  }

  /** The colour grade: ?grade= when set (0 off), else the mood's own (Mood.grade; the opening's golden takes 3). */
  private setGrade(): void { setGrade(optNum('grade', this.mood.grade ?? 0)); }

  /**
   * Set the scene's hour from ?mood= (day without it) and the night's knobs: the stage's lights, the lamps' baked light
   * and their glows, the carried lights. Run at each scene's load; a change of mood recompiles the lit materials.
   */
  setMood(): void {
    this.far.dress();   // (its bakes leave out what draws no colour)
    const m = this.setLight(this.kit.name);
    this.setShadowSize(this.shadowAsk);
    setWaterColours(m.water);
    GROUND_U.grLush.value = m.lush ?? 0; this.ground?.invalidate();
    this.lampMap?.dispose(); this.lampMap = null; MOOD_U.mdLamp.value = null;
    this.heightMap?.dispose(); this.dawnMap?.dispose(); this.heightMap = this.dawnMap = null; noContact();
    for (const g of [...this.lampGlow.children]) { this.lampGlow.remove(g); if ((g as THREE.Sprite).isSprite) ((g as THREE.Sprite).material as THREE.SpriteMaterial).dispose(); else if (g !== this.wayGlow) (g as THREE.InstancedMesh).dispose(); }
    for (const g of [...this.wayGlow.children]) { this.wayGlow.remove(g); (g as THREE.InstancedMesh).dispose(); }
    if (this.look) return;   // (nothing of the land is drawn: places.ts)
    const lamps = this.kit.lamps, [w, d] = this.kit.data.size;
    // trees come out of their batches for a bake, so they can be left out of it
    const trees = this.kit.canopies, batch = this.kit.batch, apart = [...trees];
    // (and so do pieces that stand clear of the ground, or whose top is wide over a thin post)
    this.kit.root.traverse((o) => { if (typeof o.userData.inst === 'number' && kitPiece(this.kit.data.instances[o.userData.inst]?.p)?.raised) apart.push(o); });
    const bake = <T>(fn: () => T): T => { for (const p of apart) batch?.cut(p, true); try { return fn(); } finally { for (const p of apart) batch?.cut(p, false); } };
    if (m.contact) {
      // the contact shade reads the scene's heights (kit-ground.ts cloudify); the leaf shade, each crown's shadow along the sun
      const over = (t: THREE.Object3D) => kitPiece(this.kit.data.instances[t.userData.inst]?.p)?.crown;
      // (the bake has room for so many: those over a trunk that goes out of the picture first, the rest as they come)
      const crowns = [...trees.filter(over), ...trees.filter((t) => !over(t))].map((t): Crown => {
        const b = new THREE.Box3().setFromObject(t), wide = over(t);
        // (a crown nobody sees)
        if (wide) return { x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2, r: wide, top: b.max.y + 4, foot: b.min.y, under: b.max.y - 6 };
        return { x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2, r: Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2, top: b.max.y, foot: b.min.y, under: b.min.y + 0.4 * (b.max.y - b.min.y) };
      }).filter((c) => Number.isFinite(c.r) && c.r > 0);
      // toward the sun, from the mood's own direction: draw() only moves the light there later, so the light's position is still the previous scene's
      const sun = sunAt(m, new THREE.Vector3(), new THREE.Vector3()).normalize();
      // what closes a court in, so trees out of view leave it clean: the built pieces (walls, buildings), not cliffs or trees
      const built = this.kit.occluders.map((o) => o.obj).filter((o) => {
        const inst = typeof o.userData.inst === 'number' ? this.kit.data.instances[o.userData.inst] : undefined;
        return !trees.includes(o) && !(inst && /^(cliff\.|edge\.(?!wall|parapet))/.test(inst.p));
      });
      // the grass floors and fight grounds, so drift shade crosses a path through a lawn but not a plaza
      const lawns: THREE.Object3D[] = [];
      this.kit.root.traverse((o) => { const f = o.userData.floor as { mat?: string } | undefined; if (f && /^(lawn|meadow|woods|arena)$/.test(f.mat ?? '')) lawns.push(o); });
      // (batched pieces are hidden: shown on their own for the bakes that draw only them)
      for (const o of [...built, ...lawns]) batch?.cut(o, true);
      let light: THREE.WebGLRenderTarget | null = null;
      const contact = (to: THREE.Vector3) => bake(() => bakeContact(this.renderer, this.scene, this.kit.root, [0, 0, w, d], apart, crowns, to, built, lawns, to, light?.texture));
      try {
        if (MOOD.hours && lamps.length) light = this.packLamps(bake);
        this.heightMap = contact(sun);
        if (MOOD.hours) this.dawnMap = contact(new THREE.Vector3(...DAWN_SUN).normalize());
      } finally { light?.dispose(); for (const o of [...built, ...lawns]) batch?.cut(o, false); }
      useContact(this.heightMap, [0, 0, w, d]);
    }
    if (m.lamps > 0 && lamps.length) {
      this.lampMap = bake(() => bakeLamps(this.renderer, this.scene, this.kit.root, [0, 0, w, d], lamps, trees));
      MOOD_U.mdLamp.value = this.lampMap.texture; MOOD_U.mdLampBox.value.set(0, 0, 1 / w, 1 / d);
      const k = MOOD_U.mdLampOn.value;
      for (const l of lamps) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(l.color).multiplyScalar(2.2 * Math.min(1.5, k)), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
        s.position.set(l.x, l.y - 0.6, l.z); s.scale.setScalar(1.6 + 1.2 * Math.min(1.5, k));
        this.lampGlow.add(s);
      }
    }
    this.lampGlow.updateMatrixWorld(true);
    this.hour = undefined;   // (the next frame puts its hour back on)
  }

  /** Which group of the way back's lamps (sim HOME.lamps) stands at scene (x, z); -1 for any other lamp. */
  private wayGroup(x: number, z: number): number {
    const def = ROOMS[this.kit.name as Room], m = def && markerOf(def, 'court--armillary');
    return m ? HOME.lamps.findIndex((g) => g.some(([dx, dy]) => Math.hypot(m.x + dx + def.w / 2 - x, m.y + dy + def.h / 2 - z) < 1.5)) : -1;
  }
  /** The lamps' light for a scene whose hours go by, as mood.ts HOURS_PARS reads it, and their glows. */
  private packLamps(bake: <T>(fn: () => T) => T): THREE.WebGLRenderTarget {
    const [w, d] = this.kit.data.size;
    this.lampGlow.add(this.wayGlow);
    const lamps = this.kit.lamps.filter((l) => !l.late);
    const at = new THREE.Matrix4(), way = lamps.filter((l) => this.wayGroup(l.x, l.z) >= 0);
    for (const [group, some] of [[this.lampGlow, lamps.filter((l) => !way.includes(l))], [this.wayGlow, way]] as const) {
      if (!some.length) continue;
      const glows = new THREE.InstancedMesh(this.glowQuad, this.glowMat, some.length);
      some.forEach((l, i) => glows.setMatrixAt(i, l.glow ? at.makeTranslation(l.glow) : at.makeTranslation(l.x, l.y - 0.6, l.z)));
      group.add(glows);
    }
    return bake(() => bakeLamps(this.renderer, this.scene, this.kit.root, [0, 0, w, d], lamps, this.kit.canopies, (l) => {
      const k = this.wayGroup(l.x, l.z);
      return k < 0 ? [l.power, 0, 0] : [0, l.power, l.power * k];
    }));
  }

  /** The hour's lights, haze and grade for a scene, without what is baked from its pieces: all of the mood that its materials' programs depend on. */
  private setLight(scene: string): Mood {
    MOOD.level = optNum('nightlevel', 1); MOOD.lampK = optNum('lamps', 1); MOOD.carryK = optNum('carry', 1); MOOD.shadows = optOn('moonshadow');
    setHours(!opt('mood') && (isLand(scene) || SCENE_HOURS.has(scene)));
    const m = (this.mood = applyMood((this.look && !opt('mood') ? moodOf(this.look) : this.indoors && SCENE_MOOD[scene] === 'indoors' ? 'lamplit' : opt('mood')) ?? SCENE_MOOD[scene] ?? (isLand(scene) ? 'golden' : 'day'), { renderer: this.renderer, scene: this.scene, sun: this.sun }));
    this.hour = undefined; this.under = null;
    this.setGrade();
    for (const l of this.carry) { if (m.carry > 0) this.scene.add(l); else this.scene.remove(l); l.intensity = 0; l.distance = m.carryRange; }
    this.ground?.seeLights(this.scene);
    return m;
  }

  /** Lamplight while the rooms of a made fight are under ground, night for a fight by night, and the scene's own light after. */
  private goUnder(w: World): void {
    const f = lookOf(w) || this.kit.name !== sceneOf(w.def.id) || opt('mood') ? undefined : challengeNow(w)?.fight, on = f?.dark ? 'dark' : f?.night ? 'night' : null;
    if (on === this.under) return;
    this.under = on;
    const st = { renderer: this.renderer, scene: this.scene, sun: this.sun }, graded = opt('grade') === null;
    if (on === 'night') this.mood = setHour(HOUR.late, st, graded); else if (on) this.mood = setUnder(st, graded); else this.setLight(this.kit.name);
  }

  /** To a fight's own place and back to the land (places.ts). */
  private goPlace(w: World): void {
    this.wanted = w;
    if (!this.kit.ready || this.kit.name !== sceneOf(w.def.id)) return;
    const look = lookOf(w), other = look !== this.look;
    this.look = look;
    // (shown again before its light is set: the land's shade is baked from what stands in it)
    this.kit.root.visible = !look; if (!look) this.kit.over = null;
    if (other) { this.setMood(); this.spells.stage.rewarm(); }
    if (!look) return;
    void this.placeView().prepare(w);
    const { fight } = challengeNow(w)!, [px, py] = PLACES[fight.place];
    if (!this.kit.over) { const h = this.kit.levelAt(sceneX(px), sceneZ(py)); this.floorAt = Number.isNaN(h) ? 0 : h; }
    this.kit.over = (x, z) => this.floorAt + (this.places?.ground(simX(x), simY(z)) ?? 0);
  }
  private placeView(): PlaceView { return (this.places ??= new PlaceView(this.scene, this.spells.stage, () => this.spells.stage.rewarm())); }
  /** The height a fight's own place lies at. */
  private floorAt = 0;

  /** The light on trial in the barrow (indoor-light.ts), or its own. One way to the other changes no material; on and off does. */
  private goIndoors(w: World): void {
    if (!this.kit.ready || this.kit.name !== sceneOf(w.def.id)) return;
    const way = indoorWay(w), other = !way !== !this.indoors;
    this.indoors = way;
    // (a fight's own place has a mood with lamps either way)
    if (other && !this.look) { this.setMood(); this.spells.stage.rewarm(); }
    if (this.places) this.places.aside = !!way;
    // (and back to the place's own once the trial is off there)
    if (way || (other && this.look)) lightRoom(w, this.mood, this.scene, this.sun);
  }

  /** The light of the hour the world is at (sim day.ts), or of ?hour=, in the scene whose hours go by. */
  private follow(w: World): void {
    this.goUnder(w);
    this.goIndoors(w);
    this.goPlace(w);
    this.spells.lights.dark = nightK(this.mood) * (this.mood === MOODS.lamplit || this.look ? INDOOR_DARK : 1);
    const at = MOOD.hours && this.kit.name === sceneOf(w.def.id) ? optNum('hour', dayHour(w) ?? SCENE_HOUR[this.kit.name] ?? HOUR.gold) : undefined;
    if (at === undefined || at === this.hour) return;
    this.hour = at;
    this.mood = setHour(at, { renderer: this.renderer, scene: this.scene, sun: this.sun }, opt('grade') === null);
    const map = isDawn(at) ? this.dawnMap : this.heightMap;
    if (map && MOOD_U.mdHeight.value !== map.texture) MOOD_U.mdHeight.value = map.texture;
  }

  /**
   * Free the view for good: the spell effects, the bodies, the scene, the ground bake and the renderer, and take its
   * canvases off the page. Room switches and leaving a match keep the view and reset it. why: code/2026-12-05-fx-follow-ups-2
   */
  dispose(): void {
    this.spells.dispose();
    this.shades?.dispose();
    this.oldGate?.dispose();
    this.barrow?.dispose();
    this.lobby?.dispose();
    this.places?.dispose();
    this.bodies.dispose();
    this.kit.dispose();
    this.ground.dispose();
    this.lampMap?.dispose();
    this.heightMap?.dispose();
    this.dawnMap?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.hudCanvas.remove();
  }

  /** The 3D canvas (input listens on it). */
  get canvas(): HTMLCanvasElement { return this.renderer.domElement; }

  /**
   * Load and build a room's scene (kit-scene.ts SCENES), in place of the one before. Later room changes load their own
   * scene by themselves (draw); a room with no scene plays on the last one, as on a stand-in. `guess`: where the wizards will likely stand
   * (scene u), when there is no world yet; a wrong one costs time only, since what the screen waits for is chosen once there is.
   */
  async load(scene: string, guess?: () => readonly { x: number; y: number }[]): Promise<void> {
    const enabled = this.fader.enabled;
    this.loading = scene;
    const own = this.wanted && sceneOf(this.wanted.def.id) === scene ? this.wanted : null;
    this.look = own ? lookOf(own) : undefined; this.kit.over = null;
    loadTiming.begin(scene);
    const told = loadTiming.mine();
    // before each long step: behind the loading screen a frame drawn, so the step's name is up while it holds the page
    const pause = () => (this.spells.stage.hold ? painted() : nextTask());
    this.spells.stage.stopWarm(); this.far.clear(); this.spells.stage.later = new Set();   // (what is left of the old scene's would compile in the new one's light)
    // the old scene's fader lets go now: the kit's occluder list is refilled mid-load, and a cut made then would be
    // batched in. why: code/2026-12-21-sliced-scene-build
    this.fader.dispose();
    (this as { fader: Fader }).fader = new Fader([]);
    try {
      // the driver compiles beside the downloads and the build: the spells' programs once the files are asked for, the
      // ground's, the slowest of all, once its floors are made. What the load draws itself goes first. why: code/2026-12-22-load-overlap
      const { stage } = this.spells, early = stage.hold && optOn('earlyshaders');
      this.spellsLoaded ??= this.spells.load();
      await this.spellsLoaded;
      const asked = () => {
        const m = this.setLight(scene);
        if (m.contact || m.lamps > 0) primeBakes(this.renderer, this.scene, m.lamps > 0 || MOOD.hours);
        void stage.warmEarly(this.renderer, this.camera.cam);
      };
      const floorsUp = (floors: THREE.Mesh[]) => {
        this.setLight(scene);
        const starts = this.wanted ? this.starts() : optOn('farshaders') ? (guess?.() ?? []).map(({ x, y }) => [x, y] as const) : [];
        // (one that is far may never be seen: it is made in play with the rest of what is)
        stage.warmFirst(this.renderer, this.camera.cam, this.scene, floors.filter((f) => { f.updateWorldMatrix(true, false); return !starts.length || starts.some(([x, z]) => edgeFrom(f, x, z) <= NEAR); }));
      };
      await Promise.all([this.kit.load(scene, this.opts.art !== false, early ? { asked, floorsUp } : undefined), this.bodies.loadWardrobe()]);
      if (own && this.look) await this.placeView().prepare(own);   // (after the kit's, which asks for its models the same way)
      told.enter('bake', 'the mood, the lamps and their shade');
      await pause();
      this.setMood();
      told.detail('what fades when it hides a wizard');
      await pause();
      this.fader.dispose();
      (this as { fader: Fader }).fader = new Fader(this.kit.occluders);
      this.ground.invalidate();
      // (made with the land, so that its shader is warmed up with the rest)
      if (takesTracks()) { this.snowTracks ??= new SnowTracks((x, z) => this.kit.heightAt(x, z)); this.scene.add(this.snowTracks.mesh); }
      if (this.snowTracks) { this.snowTracks.clear(); this.snowTracks.mesh.visible = takesTracks(); }
      if (takesMarks() && !this.marks) { this.marks = new MarksFromSim(new SpellMarks((x, z) => this.kit.heightAt(x, z))); this.scene.add(this.marks.marks.mesh); }
      if (this.marks) { this.marks.clear(); this.marks.marks.mesh.visible = takesMarks(); }
      this.fader.enabled = enabled;
      this.bodies.showWardrobe(true);
      if (this.loading !== scene) return;   // (another load has taken over, and warms up at its end)
      followGround(this.scene);   // (what isn't the kit's: the marks and tracks)
      this.spells.stage.rewarm();
      this.groundDue = this.spells.stage.hold;
      told.enter('shaders', 'handing them to the graphics driver');
      await pause();
    } catch (err) {
      // the scene before stays up, in its own hour again
      if (this.loading === scene && this.kit.name) { this.kit.root.visible = true; this.setMood(); this.spells.stage.rewarm(); }
      throw err;
    } finally { if (this.loading === scene) this.loading = ''; }
  }

  /** A room switch's scene didn't load (main3d.ts tells the player). */
  onSceneFailed: ((err: unknown) => void) | null = null;

  /** A scene or a fight's own place is loading, or its shaders are compiling (with `hold`, nothing new is drawn meanwhile): the loading screen's cue. */
  get busy(): boolean { return this.loading !== '' || this.spells.busy || !!this.places?.waits; }

  /**
   * Behind the loading screen with programs still to compile: a scene is loading (its steps let frames in between them,
   * and one drawn or baked there would compile the new scene's programs in that frame) or they are compiling.
   */
  private get held(): boolean { return this.spells.stage.hold && (this.loading !== '' || this.spells.stage.holding); }

  /** The scene being loaded now ('' when none). */
  private loading = '';
  /** The new scene's first ground bake is still to come: it gets a frame to itself, before the first one drawn. */
  private groundDue = false;
  private spellsLoaded: Promise<void> | null = null;

  /** Draw the 3D picture at this share of the screen's resolution (the canvas stretches it to fit). */
  setRenderScale(s: number): void {
    const pr = Math.min(devicePixelRatio, 2) * s;
    if (this.renderer.getPixelRatio() !== pr) this.renderer.setPixelRatio(pr);
  }

  /** The sun's shadow map, n texels square (over the same box: smaller is softer). */
  setShadowSize(n: number): void {
    this.shadowAsk = n;
    if (this.mood.shadow > 0) n = Math.min(n, this.mood.shadow);   // a mood caps it (the moon's shadows hardly show)
    const sh = this.sun.shadow;
    if (sh.mapSize.x === n) return;
    sh.mapSize.set(n, n);
    sh.map?.dispose(); sh.map = null;
  }

  resize(screenW: number, screenH: number): void {
    this.renderer.setSize(screenW, screenH, false);
    this.hudCanvas.width = screenW; this.hudCanvas.height = screenH;
    this.camera.resize(screenW, screenH);
    this.hud.resize(screenW, screenH);
  }

  /** Where the view stays for now, whatever stands where: a player is just back in a match (net/netplay.ts returnsTo). */
  waitAt: { x: number; y: number } | null = null;

  private weary = new WearyLook();
  /** The seats that play on this screen (two or more with gamepads); undefined for none. */
  private sharers(w: World): number[] | undefined {
    const at = Array.from({ length: MAX_SEATS }, (_, s) => s).filter((s) => w.seats.active[s] && this.isLocal(s));
    return at.length ? at : undefined;
  }
  setLocalSeat(seat: number): void { this.smooth.reset(); this.localSeat = seat; this.hud.seat = seat; this.isLocal = (s) => s === seat; }

  /** Blinks run by the body (dash.ts), on top of the rollback's corrections: where everybody is drawn. */
  private dash = new Dashes();
  private still = new Stillness();
  beforeStep(w: World): void {
    if (this.still.before(w)) return;
    this.prevX.set(w.bodies.x); this.prevY.set(w.bodies.y); this.prevKind.set(w.bodies.kind);
    this.bodies.beforeStep(w);
  }

  afterStep(w: World): void {
    if (this.still.standing) return;
    const b = w.bodies;
    if (w.trip) for (const e of w.events) if (e.kind === 'hit' && e.src !== undefined && e.src >= MAX_SEATS && e.who >= MAX_SEATS && b.arch[e.src] === ARCH.necromancer && !this.wounds.has(e.who)) this.wounds.set(e.who, { by: e.src, tick: e.tick });
    for (const e of w.events) if (e.kind === 'blink' && e.who >= 0) { this.prevX[e.who] = b.x[e.who]; this.prevY[e.who] = b.y[e.who]; }
    this.dash.afterStep(w);
    for (let i = 0; i < MAX_BODIES; i++) if (b.kind[i] && this.prevKind[i] !== b.kind[i]) { this.prevX[i] = b.x[i]; this.prevY[i] = b.y[i]; }
    if (w.trip || w.oath || hasTwist(w, 'bones') || this.deadRise) (this.deadRise ??= new DeadRise(this.spells.stage.scene, (m) => this.spells.pieces.later(m))).afterStep(w);
    if (this.kit.ready) this.stories.afterStep(w);
    prof.begin('bodies'); this.bodies.afterStep(w); this.torchbearers?.afterStep(w); if (w.magic) (this.magic ??= new EnemyMagicView(this.scene)).afterStep(w); if (w.gang) (this.gang ??= new GangView(this.scene)).afterStep(w); prof.end();
    prof.begin('spells'); this.spells.afterStep(w); if (this.marks?.marks.mesh.visible) this.marks.afterStep(w); prof.end();
    this.wildlife?.afterStep(w);
    this.arms?.afterStep(w);
    prof.begin('hud'); this.hud.afterStep(w); prof.end();
    prof.begin('sound'); this.sound?.afterStep(w, this.isLocal); prof.end();
  }

  replayStep(w: World): void { if (this.still.standing) return; this.smooth.replayed(w, this.prevX, this.prevY); this.dash.replayStep(w); this.bodies.replayStep(w); this.spells.replayStep(w); if (this.marks?.marks.mesh.visible) this.marks.afterStep(w); this.wildlife?.afterStep(w); this.torchbearers?.afterStep(w); this.magic?.afterStep(w); this.gang?.afterStep(w); this.sound?.replayStep(w, this.localSeat); }

  notePreRewind(w: World): void { this.smooth.before(w); }
  notePostRewind(w: World): void {
    this.smooth.after(w, performance.now());
    this.dash.replayed(w, this.smooth);
    this.spells.rewind(w);
    this.torchbearers?.rewind(w.clock[0]);
    this.magic?.rewind(w); this.gang?.rewind(w.clock[0]);
    this.sound?.postRewind(w);
  }

  /** Where body i is drawn (sim u), `alpha` of the way from the last step to this one, with any rollback correction. */
  drawnAt(w: World, i: number, alpha: number): [number, number] {
    const b = w.bodies, seat = wayfarerSeat(w, i, alpha);
    return [this.prevX[i] + (b.x[i] - this.prevX[i]) * alpha + this.dash.x[i] + (seat?.[0] ?? 0), this.prevY[i] + (b.y[i] - this.prevY[i]) * alpha + this.dash.y[i] + (seat?.[1] ?? 0)];
  }

  /** Where each seated wizard stands in the scene. */
  private wizardsAt(w: World, alpha: number): THREE.Vector3[] {
    const out: THREE.Vector3[] = [];
    for (let i = 0; i < MAX_SEATS; i++) if (w.bodies.kind[i]) {
      const [x, y] = this.drawnAt(w, i, alpha), sx = sceneX(x), sz = sceneZ(y);
      out.push(new THREE.Vector3(sx, this.kit.heightAt(sx, sz) || 0, sz));
    }
    return out;
  }

  /** The body `ray` is on, as the last frame drew it (body-pick.ts): only those in view are asked about, and only those near the ray limb by limb. */
  private pickBody(w: World, ray: THREE.Ray, groundAt: number, but: number, square: boolean): number {
    const b = w.bodies, pick = new Pick(ray, groundAt, square), t = this.camera.target, far = this.camera.span() * 1.2;
    let near = 0;
    for (let i = 0; i < MAX_BODIES; i++) {
      if (!b.kind[i] || i === but || isApart(w, i) || this.spells.weather.hides(w, i) || Math.hypot(sceneX(b.x[i]) - t.x, sceneZ(b.y[i]) - t.z) > far) continue;
      const up = uprightOf(w, i);
      let foot = up ? null : this.bodies.stoodAt(i);
      if (up) {
        const X = sceneX(b.x[i]), Z = sceneZ(b.y[i]), g = this.kit.heightAt(X, Z);
        foot = PICK_FOOT.set(X, Number.isNaN(g) ? t.y : g, Z);
      }
      if (!foot || ray.distanceSqToPoint(PICK_MID.copy(foot).setY(foot.y + 1.3)) > PICK_REACH ** 2) continue;
      near++;
      const cloth = square && i < MAX_SEATS ? CLOTH : 0;   // asked who stands before whom, wizards count robe and hat as offBody does
      pick.offer(i, b.r[i], (bare) => {
        const limb: Limb = cloth ? (p, q, r) => bare(p, q, r + cloth) : bare;
        if (up) limb(PICK_A.copy(foot).setY(foot.y + up[0]), PICK_B.copy(foot).setY(foot.y + up[1]), up[2]);
        else this.bodies.limbs(i, b.r[i], limb);
      });
    }
    workAdd('aim bodies', near);
    return pick.best;
  }

  draw(w: World, alpha: number, real = performance.now()): void {
    const dt = this.lastDraw ? (real - this.lastDraw) / 1000 : 0;
    // in a moment (moment-view.ts) the world's own clocks stand where its last step left them
    const acts = !!moment(w), more = alpha;
    if (acts) { alpha = 1; if (this.lastDraw) this.stood += real - this.lastDraw; }
    // under the Stillness they run slower, and a step that stands still only brings the next one nearer
    const runs = acts ? 1 : pace(w);
    if (runs < 1) { alpha = between(w, alpha); if (this.lastDraw) this.stood += (real - this.lastDraw) * (1 - runs); }
    const now = real - this.stood;
    this.lastDraw = real;
    // a new room: the scene origin is its toScene (scene-map.ts), and the camera jumps
    if (w.def !== this.def) {
      this.smooth.reset();
      this.def = w.def; setSceneOrigin(w.def); this.camera.reset();
      const scene = sceneOf(w.def.id);
      // (also back to the scene still up while another loads: loads go in order, so the last asked for ends up shown)
      if (scene && scene !== this.loading && (scene !== this.kit.name || this.loading !== '')) {
        this.wanted = w;
        void this.load(scene).catch((err) => {
          console.error(`the ${scene} scene didn't load`, err);
          // (not for a room since left)
          if (sceneOf(this.def!.id) === scene) this.onSceneFailed?.(err);
        });
      }
    }
    this.smooth.ease(real);
    this.dash.frame(w, w.clock[0] + alpha, this.smooth);
    this.follow(w);
    prof.begin('camera');
    const b = w.bodies, up: { x: number; y: number }[] = [], down: { x: number; y: number }[] = [], all: { x: number; y: number }[] = [];
    for (let s = 0; s < MAX_SEATS; s++) {
      if (b.kind[s] !== KIND.wizard || !w.seats.active[s]) continue;
      const [x, y] = this.drawnAt(w, s, alpha), p = { x, y };
      all.push(p);
      if (this.isLocal(s)) (b.downed[s] ? down : up).push(p);
    }
    const friend = this.friendLook.frame(w, this.isLocal, dt);   // (out until the fight ends: they watch a friend, friend-look.ts)
    const spots = this.waitAt ? [this.waitAt] : friend >= 0 ? [this.drawnAt(w, friend, alpha)].map(([x, y]) => ({ x, y })) : up.length ? up : down.length ? down : all;
    if (spots.length) {
      // the followed spots' middle (as follow takes it), moved and pulled out at a lookout (lookout.ts, on trial)
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of spots) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
      const look = this.lookout.frame(w.def, (x0 + x1) / 2, (y0 + y1) / 2, dt, this.camera.viewH);
      this.camera.pull = look.pull;
      // and led north at the battery's turrets (battery-lead.ts), and toward graduation's lanterns (teaching.ts)
      const north = this.batteryLead.frame(w.def, (x0 + x1) / 2, (y0 + y1) / 2, (y1 - y0) / 2, dt, this.camera.viewH, leadTo(w, !!w.battery?.drive.some((k, s) => k >= 0 && this.isLocal(s))), (x1 - x0) / 2), east = this.batteryLead.east;
      // and leant towards someone waiting for you to follow (guide.ts)
      const lean = w.guide ? (this.guide ??= new GuideView(this.scene)).towards(w, (x0 + x1) / 2, (y0 + y1) / 2, dt) : { x: 0, y: 0 };
      // and west to the shield fight's cart, north to its archers (flame-lead.ts)
      const fight = this.flameLead.frame(w, (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, dt, this.camera.viewH, w.seats.phase.some((p, s) => p !== PHASE.idle && this.isLocal(s)));
      // and round the harbor once, then west over the causeway's gap (harbor-look.ts)
      const bay = this.harborLook.frame(w, (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, dt, this.camera.viewH, w.seats.phase.some((p, s) => p !== PHASE.idle && this.isLocal(s)));
      // and to the quarry's hammer (quarry-look.ts)
      const pit = this.quarryLook.frame(w, (x0 + x1) / 2, (y0 + y1) / 2, (y1 - y0) / 2, dt, this.camera.viewH, w.seats.phase.some((p, s) => p !== PHASE.idle && this.isLocal(s)));
      // and out over the court for the ring off its track (ring-look.ts)
      const court = this.ringLook.frame(w, (x0 + x1) / 2, (y0 + y1) / 2, dt);
      // and once to the way back, as its lamps light (homecoming.ts)
      const home = this.homeLook.frame(w, (x0 + x1) / 2, (y0 + y1) / 2, (y1 - y0) / 2, this.camera.viewH);
      // and to the last fight's portals (fight-look.ts)
      const rifts = this.fightLook.frame(w, (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, dt, this.camera.viewH, w.seats.phase.some((p, s) => p !== PHASE.idle && this.isLocal(s)));
      // and to whatever a land's story has it look at (stories/)
      const story = this.stories.lean(w, (x0 + x1) / 2, (y0 + y1) / 2, dt);
      // and up the cut to the bend above the quarry (bend-look.ts)
      const bend = this.bendLook.frame(w, (x0 + x1) / 2, (y0 + y1) / 2, (y1 - y0) / 2, dt, this.camera.viewH, w.seats.phase.some((p, s) => p !== PHASE.idle && this.isLocal(s)));
      // and close in on a camp's fire while everybody here sits by it (camp-look.ts)
      const cosy = this.campLook.frame(w, up.length > 0 && !down.length && w.night?.sit.every((v, s) => v === SIT.sits || !w.seats.active[s] || !this.isLocal(s)) === true, dt, this.camera.viewH * look.pull, this.camera.cam.aspect, (x0 + x1) / 2, (y0 + y1) / 2);
      this.camera.pull = Math.max(story.pull, look.pull, fight.pull, bay.pull, pit.pull, court.pull, rifts.pull, home.pull) * cosy.pull; this.camera.pitch = cosy.pitch;
      // and in on whoever acts while everybody else stands still
      const near = (this.momentView ??= new MomentView(this.host)).frame(w, dt, this.localSeat);
      const x = cosy.x + look.x + lean.x + east + fight.x + bay.x + pit.x + court.x + rifts.x + home.x + story.x, y = cosy.y + look.y - north + lean.y + fight.y + bay.y + pit.y + court.y + rifts.y + home.y + story.y - bend - this.courtLook.frame(w, (y0 + y1) / 2, (y1 - y0) / 2, dt);
      // and ahead on the way down the screen, clear of the rune panel, or toward an enemy coming from under it, when nothing above has the view (walk-look.ts)
      const taken = !this.hud.paint.rect.shown || this.camera.pull !== 1 || Math.hypot(x - (x0 + x1) / 2, y - (y0 + y1) / 2) > 0.05;
      const ahead = this.walkLook.frame(w.def, (x0 + x1) / 2, (y0 + y1) / 2, (y1 - y0) / 2, dt, this.camera.viewH, w.seats.phase.some((p, s) => (p !== PHASE.idle || (w.seats.prevButtons[s] & BTN.area) !== 0) && this.isLocal(s)), taken, !taken && foeBelow(w, (x0 + x1) / 2, (y0 + y1) / 2, this.camera.viewH, this.isLocal), !taken && oxBelow(w, (x0 + x1) / 2, (y0 + y1) / 2, this.camera.viewH, this.isLocal));
      // (the next fight to rate is at another place of the same room,
      // and a friend watched, or the way back from one, can be far off)
      if ((w.mode.id === 'challenge' || this.friendLook.turned) && Math.hypot(sceneX(x) - this.camera.target.x, sceneZ(y) - this.camera.target.z) > JUMPS) this.camera.reset();
      this.camera.pull += (near.pull - this.camera.pull) * near.k;
      const spot = { x: x + (near.x - x) * near.over, y: y + ahead + (near.y - y - ahead) * near.over };
      this.camera.follow([inLobby(w) ? heldInHall(spot, this.camera.halfWidth(), this.camera.span(), (y1 - y0) / 2) : spot], dt);
    }
    prof.end();
    const ground = (x: number, y: number, out = new THREE.Vector3()) => {
      const X = sceneX(x), Z = sceneZ(y), g = this.kit.heightAt(X, Z);
      return out.set(X, Number.isNaN(g) ? this.camera.target.y : g, Z);
    };
    // the infusion holds the wizards it plays on: lifted, leaning back, its own clip (fx/infusion.ts)
    const infT = (w.clock[0] + alpha) / 60;
    this.bodies.fx = (i, x, y) => this.dash.bodyFx(w, i, w.clock[0] + alpha, ground) ?? (w.hurls ? this.hurls.bodyFx(w, i, alpha, x, y, (q) => this.bodies.fists(q), ground) : null) ?? this.stories.bodyFx(w, i, alpha, more, x, y) ?? momentBodyFx(w, i, more) ?? pikeBodyFx(w, i, alpha) ?? highwaymanBodyFx(w, i, alpha) ?? gangBodyFx(w, i, alpha) ?? this.deadRise?.bodyFx(w, i, alpha) ?? homeBodyFx(w, i) ?? gateFightFx(w, i, alpha) ?? gardenBodyFx(w, i, alpha) ?? yardFireBodyFx(w, i, alpha) ?? torchbearerBodyFx(w, i, alpha) ?? harborBodyFx(w, i, alpha) ?? strikesFork(w, i, villagerBodyFx(w, i, alpha), more) ?? quayBodyFx(w, i, alpha) ?? floeBodyFx(w, i, alpha, x, y, ground) ?? flameBodyFx(w, i, x, y, now) ?? iceBodyFx(w, i, now) ?? this.magic?.bodyFx(w, i, alpha) ?? fightBodyFx(w, i, alpha) ?? ringBodyFx(w, i, alpha) ?? boutBodyFx(w, i, alpha) ?? gateBodyFx(w, i, alpha) ?? this.nightCamp?.bodyFx(w, i, (w.clock[0] + alpha) / 60) ?? furrowBodyFx(w, i, alpha) ?? carriedBodyFx(w, i, alpha) ?? chairBodyFx(w, i, alpha, more) ?? patientBodyFx(w, i, alpha) ?? campBodyFx(w, i, alpha) ?? wayfarerBodyFx(w, i, alpha) ?? lawnSoldierFx(w, i, alpha) ?? guideBodyFx(w, i, alpha) ?? this.spells.weather.bodyFx(w, i, infT) ?? this.spells.mending.bodyFx(w, i, infT, x, y) ?? this.spells.infusion.bodyFx(i, infT, x, y) ?? this.dash.pullUp(w, i, w.clock[0] + alpha);
    const inside = (wideFists(w, alpha)?.out ?? 1) < 0.12 ? courtBrute(w, true) : -1;   // (his fists are all there is of him: portal.ts)
    this.bodies.standAt = (i) => (i === inside || this.spells.weather.hides(w, i) || (w.magic && this.magic?.behind(w, i, alpha)) ? false : this.batteryView.standAt(w, i));
    this.bodies.glow = (i) => (i < MAX_SEATS ? this.spells.standins.backGlow(i, w.clock[0] + alpha) : 0);
    this.hud.rune = this.localSeat >= 0 ? this.spells.infusion.rune(this.localSeat, infT, (i) => this.drawnAt(w, i, alpha)) : null;
    // the demo names the takes it's playing, to pick them by ear (Tune › URL options › Infusion takes)
    const [lx, ly] = this.drawnAt(w, Math.max(0, this.localSeat), alpha);
    this.hud.caption = this.spells.infusion.demo && this.spells.infusion.bodyFx(Math.max(0, this.localSeat), infT, lx, ly) && lastInfusionTakes() ? `TAKES: ${lastInfusionTakes().toUpperCase()}` : null;
    // a beam's target shows its new statuses as the beam's line reaches it, on the body as in the effects (fx/status-hold.ts)
    const wades = w.terrain.depth.length > 0;
    if (wades) (this.wade ??= new WadeView(this.scene, (x, y) => { const h = this.kit.levelAt(sceneX(x), sceneZ(y)); return Number.isNaN(h) ? this.camera.target.y : h; })).begin(w, alpha, this.kit.loadedAt); else this.wade?.hide();
    this.bodies.sinks = wades ? (i, x, y, h) => { const bed = w.lake ? onBed(w, i, alpha) : null; return bed === null ? this.wade!.sinks(w, i, x, y, h) : this.wade!.faceAt(w, x, y) + bed; } : null;
    const held = w.trip ? bonds(w) : [], dead = new Set(held.map(([, i]) => i)); this.bodies.risen = held.length ? (i) => dead.has(i) : null;
    const line = this.hud.said;   // (as the box had it a frame ago)
    nowSays(line ? { key: line.key, text: line.text, x: sceneX(line.x), z: sceneZ(line.y), body: line.body } : null, (tickOf(w) + alpha) / 60);
    prof.begin('bodies'); this.bodies.update(this.spells.statusView(w, w.clock[0] / 60), alpha, now, (x, y) => ground(x, y), this.dash); prof.end();
    prof.begin('spells');
    // the effects clock is sim time, as the FX lab runs it
    const hand = new THREE.Vector3();
    this.spells.frame(w, w.clock[0] / 60, {
      alpha, localSeat: this.localSeat, eyes: this.friendLook.seat >= 0 ? [this.friendLook.seat] : this.sharers(w), cam: this.camera.cam, groundY: this.camera.target.y, bodyAt: (i) => this.drawnAt(w, i, alpha), dashLate: (who, tick) => this.dash.late(who, tick),
      bearersOf: i => this.bodies.bearersOf(i), wardrobeBearers: () => this.bodies.wardrobeBearers(),
      weaponAt: i => this.bodies.weaponAt(i),
      weaponBase: i => this.bodies.weaponBase(i),
      guardAt: i => this.bodies.guardAt(i),
      staffTip: i => this.bodies.staffTip(i),
      wardMesh: (i) => this.bodies.wardMesh(i),
      warded: w.basin ? this.basin?.warded() : undefined,
      castAt: (i) => { const d = this.batteryView.castAt(w, i, ground); if (d) return d; const p = this.bodies.castAt(i, hand); return p ? [p.x - sceneX(0), p.y, p.z - sceneZ(0)] : null; },
      openHand: (i) => { const p = this.bodies.fists(i)?.[0]; return p ? [p.x - sceneX(0), p.y, p.z - sceneZ(0)] : null; },
    });
    prof.end();
    prof.begin('fader');
    // hidden wizards: a hole through what stands between the camera and each wizard, a partner's as well as your own (fade.ts)
    const targets: { x: number; y: number; z: number; h: number }[] = [];
    for (let s = 0; s < MAX_SEATS; s++) {
      if (b.kind[s] !== KIND.wizard || !w.seats.active[s]) continue;
      const [x, y] = this.drawnAt(w, s, alpha), p = ground(x, y);
      const t = { x: p.x, y: p.y, z: p.z, h: WIZ_H };
      if (this.isLocal(s)) targets.unshift(t); else targets.push(t);
    }
    if (targets[0]) this.camera.fallbackY = targets[0].y;   // a local wizard's, first
    // and their soft contact shade (kit-ground.ts contactShade), in a mood that has it
    MOOD_U.mdFeet.value.forEach((f, i) => { const t = targets[i]; if (t && this.mood.contact) f.set(t.x, t.z, t.y, 0.8); else f.set(0, 0, 0, 0); });
    const said = this.speaker(w, alpha, ground);   // and whoever is speaking to the local wizard shows through what hides them
    if (said) targets.push(said);
    const lead = this.leader(w, alpha, ground);   // and whoever they are following (the speaker already, when it is them)
    if (lead && !(said && said.x === lead.x && said.z === lead.z)) targets.push(lead);
    const crowd = this.crowd(w, alpha, ground);   // and the infirmary's walking hurt, as one
    if (crowd) targets.push(crowd);
    this.fader.update(this.camera.cam, targets, dt, this.renderer.getDrawingBufferSize(this.bufSize), this.hiddenFoes(w, alpha, ground), this.folkBehind(w, alpha, ground));
    prof.end();
    prof.begin('grass pushers');
    // the sun and its shadow box ride along with the view
    const t = this.camera.target;
    TRUNK_U.tkFar.value = this.camera.cam.position.distanceTo(t);
    // the shadow box moves in whole shadow-map texels (in the light's own right/up), or every edge swims as the view glides. why: code/2026-12-19-shadow-texel-snap
    const sc = this.sun.shadow.camera, texel = (sc.right - sc.left) / this.sun.shadow.mapSize.x, sm = this.mood.sunAt;
    const snz = SNAP_Z.set(sm[0], sm[1], sm[2]).normalize(), snx = SNAP_X.set(snz.z, 0, -snz.x).normalize(), sny = SNAP_Y.crossVectors(snz, snx);
    const sx = Math.round(SNAP_T.copy(t).dot(snx) / texel) * texel, sy = Math.round(SNAP_T.copy(t).dot(sny) / texel) * texel, sz = SNAP_T.copy(t).dot(snz);
    const snapped = SNAP_T.set(0, 0, 0).addScaledVector(snx, sx).addScaledVector(sny, sy).addScaledVector(snz, sz);
    sunAt(this.mood, snapped, this.sun.position); this.sun.target.position.copy(snapped);
    // in a hazy mood: the haze below the lowest ground any wizard stands on, and the sun's way for the water's glitter (mood.ts)
    if (this.scene.fog) {
      let low = Infinity;
      for (let s = 0; s < MAX_SEATS; s++) {
        if (b.kind[s] !== KIND.wizard || !w.seats.active[s]) continue;
        const [x, y] = this.drawnAt(w, s, alpha); low = Math.min(low, ground(x, y).y);
      }
      hazeAt(this.scene, this.kit.root, Number.isFinite(low) ? low : t.y, this.sun.position, snapped, 1 / 0.6);
    }
    // by night outdoors a light goes with each wizard (fx/lights.ts). why: design/2027-01-02-wizards-carry-a-light-by-night
    if (this.carries) {
      const on: THREE.Vector3[] = [];
      for (let s = 0; s < MAX_SEATS; s++) if (b.kind[s] === KIND.wizard && w.seats.active[s]) on.push(ground(...this.drawnAt(w, s, alpha)).clone());
      this.spells.lights.carried(on, MOOD.carryK);
    }
    // the same in a mood that has lights for it, a little over the head
    if (this.mood.carry > 0) for (let s = 0; s < MAX_SEATS; s++) {
      const l = this.carry[s], on = b.kind[s] === KIND.wizard && w.seats.active[s];
      l.intensity = on && this.indoors !== 'cascades' ? this.mood.carry * MOOD.carryK * (this.indoors ? wizardsLight(w) : 1) : 0;
      if (on) { const [x, y] = this.drawnAt(w, s, alpha), p = ground(x, y); l.position.set(p.x, p.y + WIZ_H + 0.4, p.z); }
    }
    // the grass parts round whoever stands in it: the eight bodies nearest the view's middle (kit-ground.ts)
    const walkers: { x: number; z: number; r: number; d: number }[] = [], tread: Walker[] = [];
    for (let i = 0; i < MAX_BODIES; i++) {
      if (!b.kind[i]) continue;
      const [x, y] = this.drawnAt(w, i, alpha), p = ground(x, y);
      if (onKeepersStone(w, b.x[i], b.y[i]) || this.piece?.floored(x, y)) continue;   // (no grass on it for feet to stand in)
      tread.push({ id: i, x: p.x, z: p.z, r: Math.max(0.3, b.r[i]), up: leaping(w, i, alpha).up > 0.1 });
      walkers.push({ x: p.x, z: p.z, r: Math.max(0.3, b.r[i]), d: (p.x - t.x) ** 2 + (p.z - t.z) ** 2 });
    }
    if (this.snowTracks?.mesh.visible) { this.snowTracks.sync(tread, t.x, t.z); this.snowTracks.upload(this.renderer); }
    if (this.marks?.marks.mesh.visible) { this.marks.marks.sync(t.x, t.z, (w.clock[0] + alpha) / 60); this.marks.marks.upload(this.renderer); }
    setGrassPushers(walkers.sort((a, c) => a.d - c.d).slice(0, 8));
    prof.end();
    prof.begin('kit');
    if (this.kit.ready) {   // (not mid-build: kit-scene.ts load)
      const { glow } = this.spells.lights;
      syncInfirmary(w);   // the infirmary's vines and glyph lines follow the fix (view3d/infirmary.ts)
      if (w.inf) (this.life ??= new LifeSource(this.scene, this.spells.stage.scene)).sync(w, alpha, this.kit.data); else this.life?.hide();
      if (w.inf) (this.wellArrow ??= new GroundArrow(this.scene)).sync(now, (s) => (this.isLocal(s) ? wellArrow(w, s) : undefined), (s) => this.drawnAt(w, s, alpha), ground, !wellFree(w));
      else this.wellArrow?.hide();
      if (w.bout) (this.hopMark ??= new HopMark(this.scene)).sync(w, now, (s) => this.isLocal(s), ground);
      else this.hopMark?.hide();
      if (w.road) (this.road ??= new RoadView((this.cuttings ??= new Cuttings(this.scene)))).sync(w, this.kit.root, ground);   // the thorns on the way there (view3d/road.ts)
      else this.road?.hide();
      if (w.inf) (this.knots ??= new VineKnots((this.cuttings ??= new Cuttings(this.scene)))).sync(w, this.kit.root, ground);
      else this.knots?.hide();
      if (w.inf) (this.arms ??= new VineArms(this.scene, this.cuttings!)).sync(w, this.kit.root, now / 1000, ground);
      else this.arms?.hide();
      this.cuttings?.sync(now);
      if (w.teach) (this.teaching ??= new TeachView(this.scene, glow)).sync(w, now, ground);
      else this.teaching?.hide();
      this.batteryView.way(w, now, (s) => this.isLocal(s), (s) => this.drawnAt(w, s, alpha), ground);
      syncRoadOut(w);
      if (w.bend) (this.west ??= new WestLamps(this.scene)).sync(w, alpha, ground); else this.west?.hide();
      if (w.wagons) (this.wagons ??= new WagonsView(this.scene)).sync(w, alpha, ground); else this.wagons?.hide();
      if (w.runners) (this.cracks ??= new WayCracks(this.scene)).sync(w, alpha, this.kit.ready, ground); else this.cracks?.hide();
      if (w.bend) (this.leak ??= new BendLeak(this.scene)).sync(w, alpha, ground); else this.leak?.hide();
      if (w.guide) (this.guide ??= new GuideView(this.scene)).sync(w, now, (s) => this.isLocal(s), (i) => this.drawnAt(w, i, alpha), (x, y) => ground(x, y));
      else this.guide?.hide();
      prof.begin('garden');
      if (gardenHere(w)) (this.garden ??= new GardenView(this.scene)).sync(w, alpha, ground);
      else this.garden?.hide();
      prof.end();
      prof.begin('gate fight');
      if (gateBody(w, 'guard') >= 0) (this.gateFight ??= new GateFightView(this.kit.root)).sync(w, ground);
      else this.gateFight?.hide();
      prof.end();
      // the hurt by the well: nothing is made or posed while nobody is near it
      prof.begin('patients');
      if (patientsHere(w)) (this.patients ??= new PatientsView(this.scene)).sync(w, alpha, now / 1000, (i) => this.drawnAt(w, i, alpha), ground, this.kit.data);
      else this.patients?.hide();
      prof.end();
      if (wades) this.wade!.sync(w, simX(this.camera.target.x), simY(this.camera.target.z), (i) => this.drawnAt(w, i, alpha));
      if (sinkOf(w)) (this.sunk ??= new SunkRings(this.scene)).sync(w, now, (i) => this.drawnAt(w, i, alpha), ground, this.kit.loadedAt); else this.sunk?.hide();
      if (w.run) (this.survive ??= new SurviveView(this.scene)).sync(w, now, ground); else this.survive?.hide();
      const fight = flameOn(w) ? flameSite(w.def) : undefined;
      if (this.flame && fight && this.flame.site !== fight) { this.flame.dispose(); this.flame = null; }
      prof.begin('burning cart');
      if (fight) (this.flame ??= new FlameView(this.scene, this.spells.stage.scene, fight, glow)).sync(w, now, ground); else this.flame?.hide();
      prof.end();
      prof.begin('harbor');
      if (w.ice && !isHarbor(w)) (this.ice ??= new IceView(this.scene, w, glow)).sync(w, alpha); else this.ice?.hide();
      if (isHarbor(w)) (this.harbor ??= new HarborView(this.scene, this.spells.stage.scene, w)).sync(w, alpha, ground, this.kit.root, this.kit.loadedAt, this.kit.data); else this.harbor?.hide();
      if (isHarbor(w)) (this.harborRock ??= new HarborRockView(this.scene, this.spells.stage.scene)).sync(w, alpha, this.kit.data); else this.harborRock?.hide();
      if (isHarbor(w)) (this.floes ??= new FloesView(this.scene)).sync(w, alpha, ground); else this.floes?.hide();
      if (isHarbor(w)) (this.stormSea ??= new StormSea(this.scene, w)).sync(w, alpha, ground, this.kit.root, this.kit.loadedAt, this.renderer, this.camera.cam); else this.stormSea?.hide();
      prof.end();
      prof.begin('quarry');
      if (w.quarry) (this.quarry ??= new QuarryView(this.scene, this.spells.stage.scene, this.spells.earth.impacts, ground)).sync(w, alpha, this.kit.data, ground); else this.quarry?.hide();
      prof.begin('court ring');
      if (w.ring) (this.courtRing ??= new CourtRingView(this.scene)).sync(w, alpha, this.kit.data, ground); else { this.courtRing?.hide(); looseSpin('even'); }
      prof.end();
      prof.begin('way back');
      if (w.home && this.kit.name === sceneOf(w.def.id)) (this.home ??= new HomeView(this.scene)).sync(w, now, this.camera.target, (s) => this.isLocal(s), (s) => this.drawnAt(w, s, alpha), ground, (p) => this.fader.passageGone(p), (s) => this.hud.folded(s)); else this.home?.hide();
      prof.end();
      prof.begin('basin');
      if (w.basin && this.kit.name === sceneOf(w.def.id)) (this.basin ??= this.withBefore(new BasinView(this.scene, this.spells.stage.scene))).sync(w, now, ground, this.busy); else this.basin?.hide();
      prof.end();
      // what the goblins with torches carry, made with the room where they come so that its shaders are ready
      prof.begin('torchbearers');
      if (!this.torchbearers && (w.flame || anyTorchbearer(w))) this.torchbearers = new TorchbearersView(this.scene, this.spells.stage.scene);
      this.torchbearers?.sync(w, (w.clock[0] + alpha) / 60, this.bodies, ground);
      prof.end();
      prof.begin('enemy magic');
      if (w.magic) (this.magic ??= new EnemyMagicView(this.scene)).sync(w, (w.clock[0] + alpha) / 60, this.bodies, this.camera.cam, ground); else this.magic?.hide();
      prof.end();
      prof.begin('snow');
      if (w.mainGate) (this.snow ??= new SnowView(this.scene, w)).sync(w, (w.clock[0] + alpha) / 60, this.camera.target); else this.snow?.hide();
      prof.end();
      // the burning yard, made with the room for its shaders
      prof.begin('burning yard');
      if (w.yardFire) (this.yardFire ??= new YardFireView(this.scene, this.spells.stage.scene)).load();
      if (w.harbor && yardFireCalled(w)) loadHarborFolk();
      if (w.yardFire && yardFireLaid(w) && yardNear(w)) this.yardFire!.sync(w, (w.clock[0] + alpha) / 60, (i) => this.drawnAt(w, i, alpha), ground, (i) => this.bodies.fists(i)); else this.yardFire?.hide();
      prof.end();
      const onRoad = (!!w.trip || w.mode.id === 'challenge') && !this.look; // (the fights to rate are on the first road)
      if (w.mode.id === 'wilds' || onRoad) (this.campfire ??= new CampfireView(this.scene, this.spells.stage.scene)).sync(w, (w.clock[0] + alpha) / 60, ground, this.camera.target); else this.campfire?.hide();
      if (onRoad && optOn('woodmist') && this.kit.ready && this.kit.name === sceneOf(w.def.id)) (this.woodMist ??= new WoodMist(this.scene)).sync(this.kit.data, (x, z) => this.kit.heightAt(x, z), (w.clock[0] + alpha) / 60, this.hour ?? HOUR.gold, this.mood); else this.woodMist?.hide();
      if (onRoad && optOn('woodlight') && this.kit.ready && this.kit.name === sceneOf(w.def.id)) (this.woodLight ??= new WoodLight(this.scene)).sync(this.kit.data, (x, z) => this.kit.heightAt(x, z), (w.clock[0] + alpha) / 60, this.hour ?? HOUR.gold, this.mood, this.wizardsAt(w, alpha)); else this.woodLight?.hide();
      if (w.night) (this.nightCamp ??= new NightCampView(this.scene)).draw(w, (w.clock[0] + alpha) / 60, dt, (s) => this.isLocal(s), ground); else this.nightCamp?.hide();
      if (w.folk) (this.villagerDoors ??= new VillagerDoors(this.scene)).update(w, dt, ground); else this.villagerDoors?.hide();
      if (w.folk) (this.villagerGift ??= new VillagerGift(this.scene)).update(w, alpha, (i) => this.drawnAt(w, i, alpha), ground, (i) => this.bodies.fists(i)); else this.villagerGift?.hide();
      if (w.folk) (this.villagerThings ??= new VillagerThings(this.scene)).update(w, this.camera.target, ground, (i, bones) => this.bodies.skinAt(i, bones)); else this.villagerThings?.hide();
      if (onRoad) (this.townLamps ??= new TownLamps(this.scene)).sync(townLamps(w), (w.clock[0] + alpha) / 60, ground, !inLamps(w) ? 1 : taleEnded(w) ? 0 : 0.6, castsNow(w, (i) => this.drawnAt(w, i, alpha), ground)); else this.townLamps?.hide();
      if (onRoad && this.kit.ready && this.kit.name === sceneOf(w.def.id)) (this.animals ??= new AnimalsView(this.scene)).sync(w, this.kit.data, dt, this.camera.target, this.hour ?? HOUR.gold, ground); else this.animals?.hide();
      if (w.trip && onRoad && optOn('wildlife') && this.kit.ready && this.kit.name === sceneOf(w.def.id)) (this.wildlife ??= new WildlifeView(this.scene)).sync(w, this.kit.data, dt, this.camera.cam, this.camera.target, this.hour ?? HOUR.gold, ground); else this.wildlife?.hide();
      if (onRoad && this.kit.ready && this.kit.name === sceneOf(w.def.id)) (this.storyThings ??= new StoryThings(this.scene)).sync(w, this.kit.data, this.camera.target, ground, this.kit.occluders); else this.storyThings?.hide();
      if (this.shades || hasShades(w)) (this.shades ??= new ShadesView(this.spells.stage.scene)).sync(w, (w.clock[0] + alpha) / 60, this.bodies, this.camera.cam, (i) => this.drawnAt(w, i, alpha), (x, y) => ground(x, y).y);
      if (!w.piece) this.piece?.hide(); // (before another lays its floor there: each puts the same plants away and gives them back)
      if (this.look && this.kit.ready && this.kit.name === sceneOf(w.def.id)) this.placeView().sync(w, (w.clock[0] + alpha) / 60, this.floorAt, (i) => this.drawnAt(w, i, alpha)); else this.places?.hide();
      const lit = !this.indoors ? undefined : this.look ? this.places?.lit() : inBarrow(w) ? this.barrow?.lit(w) : undefined;
      if (lit) (this.indoorLight ??= new IndoorLight(this.scene, this.spells.stage, this.spells.lights)).sync(w, (w.clock[0] + alpha) / 60, lit, ground, (i) => this.drawnAt(w, i, alpha), this.camera.floorSeen()); else this.indoorLight?.off();
      if (w.post && this.kit.ready && this.kit.name === sceneOf(w.def.id)) (this.post ??= new PostView(this.scene)).sync(w, (w.clock[0] + alpha) / 60, ground, this.kit.loadedAt, (s) => this.isLocal(s), (i) => this.drawnAt(w, i, alpha)); else this.post?.hide();
      if (w.piece && this.kit.ready && this.kit.name === sceneOf(w.def.id)) (this.piece ??= new SetPieceView(this.scene)).sync(w, (w.clock[0] + alpha) / 60, (i) => this.drawnAt(w, i, alpha), ground, this.kit.loadedAt); else this.piece?.hide();
      if (w.mine && this.kit.ready && this.kit.name === sceneOf(w.def.id)) (this.mine ??= new MineView(this.scene)).sync(w, (w.clock[0] + alpha) / 60, ground, this.kit.loadedAt); else this.mine?.hide();
      if (TwistView.shows(w)) (this.twists ??= new TwistView(this.scene)).sync(w, (w.clock[0] + alpha) / 60, alpha, (i) => this.drawnAt(w, i, alpha), ground); else this.twists?.hide();
      if (GangView.shows(w)) (this.gang ??= new GangView(this.scene)).sync(w, (w.clock[0] + alpha) / 60, alpha, (i) => this.drawnAt(w, i, alpha), ground); else this.gang?.hide();
      if (onRoad || w.mode.id === 'foes' || hasDrum(w)) (this.warDrums ??= new WarDrums(this.scene)).sync(w, (w.clock[0] + alpha) / 60, ground); else this.warDrums?.hide();
      if (this.furrowFoes || w.mode.id === 'foes' || hasFurrowFoe(w)) (this.furrowFoes ??= new FurrowFoes(this.scene)).sync(w, alpha, (i) => this.drawnAt(w, i, alpha), ground); // (once made it stays: the last one's fall is still to be seen)
      if (sledgeNow(w)) (this.carried ??= new CarriedView(this.scene)).sync(w, (i) => this.drawnAt(w, i, alpha), ground); else this.carried?.hide();
      if (w.folk && w.trip) (this.pitchforks ??= new Pitchforks(this.scene)).update(w, (i) => this.drawnAt(w, i, alpha), ground, (i) => this.bodies.fists(i), (i) => forkUp(w, i, more));
      if (onRoad && this.kit.ready && this.kit.name === sceneOf(w.def.id) && markerOf(w.def, 'rick')) (this.rick ??= new RickView(this.scene, this.spells.stage.scene)).sync(w, this.kit.data, (w.clock[0] + alpha) / 60, this.camera.target, ground); else this.rick?.hide();
      if (chiefOf(w) >= 0) (this.chair ??= new ChairView(this.scene)).sync(w, alpha, (i) => this.drawnAt(w, i, alpha), ground, (i) => this.bodies.fists(i), more); else this.chair?.hide();
      if (gateNow(w) && this.kit.ready) (this.oldGate ??= new OldGateView(this.scene)).sync(w, (w.clock[0] + alpha) / 60, ground); else this.oldGate?.hide();
      if (inBarrow(w) && this.kit.ready) (this.barrow ??= new BarrowView(this.scene)).sync(w, (w.clock[0] + alpha) / 60, ground); else this.barrow?.hide();
      this.bodies.dummyLight = inLobby(w) ? 1.9 : 1;
      if (inLobby(w) && this.kit.ready) (this.lobby ??= new LobbyView(this.scene, this.spells.stage.scene)).sync(w, (w.clock[0] + alpha) / 60, ground); else this.lobby?.hide();
      this.stories.sync(w, { alpha, more, dt, at: (i) => this.drawnAt(w, i, alpha), ground, onRoad, wade: this.wade });
      if (w.stag && onRoad && inLamps(w)) this.townLamps?.shine(this.camera.target);
      // (after the stag's lamps, which say how many lights there are)
      if (w.watch && this.kit.ready) (this.watchFires ??= new WatchFiresView(this.scene, this.spells.stage.scene)).sync(w, (w.clock[0] + alpha) / 60, ground, this.camera.target); else this.watchFires?.hide();
      if (w.carter && this.kit.ready) (this.carterCart ??= new CarterCart(this.scene)).sync(w, (w.clock[0] + alpha) / 60, ground); else this.carterCart?.hide();
      if (w.carter && this.kit.ready) (this.hunterTree ??= new HunterTree(this.scene)).sync(w, ground); else this.hunterTree?.hide();
      if (w.clock[0] < this.foesAsked || w.clock[0] - this.foesAsked >= 30) { this.foesAsked = w.clock[0]; for (const arch of foesAhead(w)) for (const slug of foeModels(arch)) model(slug); } // (whoever still comes is fetched before they stand there)
      for (const [j, { by, tick }] of this.wounds) if (w.clock[0] - tick > 40 || w.clock[0] < tick) this.wounds.delete(j); else if (w.bodies.hp[j] <= 0 && w.bodies.hp[by] > 0) held.push([by, j]); // (the last one it took is seen to arrive)
      if (held.length) (this.bonds ??= new BondsView(this.scene)).sync(held, (w.clock[0] + alpha) / 60, (i) => this.drawnAt(w, i, alpha), ground, (j) => (w.clock[0] + alpha - (this.wounds.get(j)?.tick ?? -1e6)) / 60); else this.bonds?.hide();
      if (onRoad && markerOf(w.def, 'barrow')) this.graveMagic ??= new GraveMagic(this.spells.stage.scene, (m) => this.spells.pieces.later(m));
      this.deadRise?.sync(w, alpha, ground);
      this.graveMagic?.sync(w, dt, more, (i, name) => this.bodies.heldAt(i, name), ground, this.spells.lights.glow);
      // the drill's drum, sergeant and orderly: nothing is made or posed while nobody is near the yard
      if (w.drum) loadYard();
      loadGate(w);
      if (w.battery) this.gateShield ??= new GateShield(this.scene);
      this.gateShield?.sync(w, (i) => this.drawnAt(w, i, alpha), ground, now / 1000);
      prof.begin('guards yard');
      if (w.drum && yardNear(w)) {
        (this.drum ??= new DrumView(this.scene, glow)).sync(w, alpha, now, ground);
        (this.bout ??= new BoutView(this.scene)).sync(w, alpha, ground);
        if (yardLaid(w) && !oldSoldierHere(w) && !yardFireCalled(w)) (this.bram ??= new OldSoldierView(this.scene)).sync(w, alpha, ground); else this.bram?.hide();
        // once she sets off to lead you she is a body (guide.ts), not the one standing by the floor
        if (!yardFireCalled(w) && (leadPhase(w, ORDERLY_LEAD) <= LEAD_PHASE.wait || leadPhase(w, ORDERLY_LEAD) === LEAD_PHASE.off)) (this.orderly ??= new OrderlyView(this.scene, glow)).sync(w, now, ground);
        else this.orderly?.hide();
      } else { this.drum?.hide(); this.bout?.hide(); this.bram?.hide(); this.orderly?.hide(); }
      prof.end();
      prof.begin('battery');
      this.batteryView.sync(w, ground, this.kit);   // a battery's heads, circles, stakes and feed lines (view3d/battery.ts)
      prof.end();
    }
    prof.begin('townsfolk');
    if (this.kit.ready && this.kit.name === sceneOf(w.def.id)) this.folk.sync(w.def, this.kit.name, this.kit.data, (x, z) => this.kit.heightAt(x, z));
    this.folk.update(now / 1000, this.camera.target, this.camera.viewH, folkBeat(w), this.hush(w, now / 1000, ground), this.gone(w), (who) => {
      const guard = who === 'roadGuard' && w.talk ? roadGuardLooks(w) : undefined;
      if (guard) return { x: sceneX(guard[0]), z: sceneZ(guard[1]), speaks: false };
      const said = w.talk ? speakingFor(w, who) : -1, at = said >= 0 ? speakerAt(w, who, said) : undefined, i = at ? nearestSeat(w, at[0], at[1]) : -1;
      return i >= 0 ? { x: sceneX(b.x[i]), z: sceneZ(b.y[i]), speaks: true } : undefined;
    });
    prof.end();
    spinKit(now / 1000);
    prof.end();
    prof.begin('ground bake'); prof.gpuBegin('ground bake'); this.bakeGround(); prof.gpuEnd(); prof.end();
    const baked = this.groundDue && !this.held;
    if (baked) { this.groundDue = false; loadTiming.enter('settle', 'frame 1 of 2'); }
    // (after everything this frame built, the battery and the wardrobe included, and once, before the warm-up in render(): these walk the whole map)
    if (this.spells.stage.due) {
      this.ground.seeLights(this.scene);
      sweepHaze(this.scene, this.kit.root);   // (without a haze too: newcomers.ts takes everybody out of it, and that is part of a program's key)
      this.fader.warm(this.kit.root);
      this.spells.stage.later = this.far.split(this.kit.root, this.starts());
    }
    // the loading screen is about to go: the wardrobe (bodies.ts) and the fader's stand-ins leave before the first frame anyone sees
    if (!this.busy) { this.bodies.showWardrobe(false); this.fader.unwarm(); }
    // whoever is new in the scene waits, undrawn, for its shaders (behind the loading screen they all compile together)
    prof.begin('newcomers');
    const { stage } = this.spells;
    if (stage.hold && optOn('newcomers')) {
      this.newcomers ??= new Newcomers(new Set([this.bodies.group, this.folk.group]), this.bodies.group);
      let lights: THREE.Object3D[] | null = null;
      // (what joins while the warm-up runs is looked over once it is done)
      if (stage.due || this.loading !== '') this.newcomers.take(this.scene, this.kit.root);
      else if (!this.busy) this.newcomers.frame(this.scene, this.kit.root, real, {
        compile: (m) => stage.compileWorn(this.renderer, this.camera.cam, this.scene, m, (lights ??= this.lightsNow())), upload: (t) => this.renderer.initTexture(t),
      });
    }
    prof.end();
    if (stage.hold && !this.busy && this.far.working) {
      prof.begin('far shaders');
      let lights: THREE.Object3D[] | null = null;
      this.far.frame(real, { compile: (m) => stage.compileWorn(this.renderer, this.camera.cam, this.scene, m, (lights ??= this.lightsNow())), busy: !!this.newcomers?.compiling,
        pictures: (m) => picturesIn(this.renderer, m), upload: (t) => this.renderer.initTexture(t) });
      prof.end();
    }
    this.spells.stage.weary = this.weary.update(w, this.localSeat, now);
    prof.begin('render'); if (!baked) this.render(); prof.end();
    prof.begin('hud'); this.hud.land = this.kit.name === w.def.id ? this.kit.data ?? undefined : undefined; this.hud.watched = this.friendLook.seat; this.hud.lift = (i) => this.spells.weather.lift(i, (w.clock[0] + alpha) / 60); this.hud.draw(this.spells.statusView(w, w.clock[0] / 60), alpha, real, this.camera, (i) => (this.spells.weather.hides(w, i) ? NOWHERE : lordAt(w, i) ?? this.drawnAt(w, i, alpha)), (x, y) => ground(x, y)); prof.end();
    this.ready = true;
    // the first frame with nothing left to wait for ends the load being timed
    if (!this.busy) { const load = loadTiming.finish(); if (load) setTimeout(() => { console.info(loadLines(load).join('\n')); loadTiming.settle(); }, 300); }   // (the last freeze is reported after its frame)
    const me = this.localSeat;
    prof.begin('sound');
    this.sound?.frame(w, { cx: t.x - sceneX(0), cy: t.z - sceneZ(0), halfW: this.camera.halfWidth(), earX: b.x[me], earY: b.y[me] }, real / 1000);
    prof.end();
    if (prof.on) {
      const ri = this.renderer.info;
      prof.count('draw calls', this.info.calls); prof.count('triangles k', this.info.triangles / 1000);
      prof.count('programs', ri.programs?.length ?? 0); prof.count('geometries', ri.memory.geometries); prof.count('textures', ri.memory.textures);
    }
  }

  /**
   * Forget what was drawn before: `w` is another world of the scene that is up, at its first tick. What follows the clock
   * starts over by seeing it go back, in a draw that shows nothing; the camera's looks are made afresh.
   */
  startOver(w: World): void {
    const { noRender } = this.opts;
    this.opts.noRender = true;
    try { this.draw(w, 0); } finally { this.opts.noRender = noRender; }
    this.spells.reset(); this.shades?.startOver(); this.townLamps?.startOver(); this.snowTracks?.clear(); this.marks?.clear();
    this.lookout = new Lookout(); this.batteryLead = new BatteryLead(); this.flameLead = new FlameLead(); this.harborLook = new HarborLook();
    this.quarryLook = new QuarryLook(); this.ringLook = new RingLook(); this.campLook = new CampLook(); this.fightLook = new FightLook();
    this.courtLook = new CourtLook(); this.friendLook = new FriendLook(); this.homeLook = new HomeLook();
    this.weary = new WearyLook(); this.stories.startOver();
    this.walkLook.reset(); this.bendLook.reset(); this.camera.reset();
  }

  /** Bake what the ground cache lacks round the view: the ground at rest, so no sheen, no tufts leaning, nobody parting the grass. */
  bakeGround(): void {
    if (this.held || this.opts.noRender) return;   // (the first bake waits for the warm-up, which compiles the floors side by side)
    this.ground.enabled = optOn('groundbake');
    GROUND_U.grTuftWind.value = this.ground.enabled ? 0 : 1;
    const t = this.camera.target;
    this.ground.update(this.renderer, this.scene, t.x, t.z, this.camera.span(), () => {
      const sheen = WEATHER.sheen.value, push = GROUND_U.grPush.value.map((p) => p.w);
      WEATHER.sheen.value = 0; for (const p of GROUND_U.grPush.value) p.w = 0;
      return () => { WEATHER.sheen.value = sheen; GROUND_U.grPush.value.forEach((p, i) => { p.w = push[i]; }); };
    });
  }

  private newcomers: Newcomers | null = null;
  /** The shaders of what stands far from where the wizards start, made in play. */
  readonly far = new FarShaders();
  /** Where the wizards stand in the scene being loaded (x, z): none when every shader is to be made behind the loading screen. */
  private starts(): [number, number][] {
    const w = this.wanted, scene = this.loading || this.kit.name, at: [number, number][] = [];
    if (!this.spells.stage.hold || !optOn('farshaders') || !w || sceneOf(w.def.id) !== scene) return at;
    for (let s = 0; s < MAX_SEATS; s++) if (w.bodies.kind[s] === KIND.wizard) at.push([w.bodies.x[s] + w.def.w / 2, w.bodies.y[s] + w.def.h / 2]);
    if (at.length && this.waitAt) at.push([this.waitAt.x + w.def.w / 2, this.waitAt.y + w.def.h / 2]);   // (coming back to a match, they look on from there)
    return at;
  }
  /** For the spike log: how many new meshes' shaders the driver has, and who was shown before theirs were ready. */
  waiting(): { compiling: number; early: readonly string[] } { return { compiling: this.newcomers?.compiling ?? 0, early: this.newcomers?.early ?? [] }; }
  /** The map's own lights, found once a build: the map is not walked for them again. */
  private kitLights: { at: number; lights: THREE.Object3D[] } | null = null;
  private lightsNow(): THREE.Object3D[] {
    const { root, loadedAt } = this.kit;
    if (this.kitLights?.at !== loadedAt) { this.kitLights = { at: loadedAt, lights: [] }; root.traverse((o) => { if ((o as THREE.Light).isLight) this.kitLights!.lights.push(o); }); }
    const shines = (o: THREE.Object3D | null): boolean => !o || (o.visible && shines(o.parent));
    return this.scene.children.flatMap((c) => (c === root ? this.kitLights!.lights.filter(shines) : lightsOf(c)));
  }

  /** `v`, whose small pictures the stage draws before each frame from now on. */
  private withBefore<V extends { before: (r: THREE.WebGLRenderer, eye: THREE.Camera) => void }>(v: V): V { this.spells.stage.before.add(v.before); return v; }

  /** Render the scene now (a report's screenshot renders, then reads the canvas in the same task). */
  render(): void {
    if (this.opts.noRender || (this.held && !this.spells.stage.holding)) return;
    const t0 = performance.now();
    this.renderer.info.reset();
    this.switches.begin(); this.newcomers?.begin();
    try { this.spells.render(this.renderer, this.scene, this.camera.cam); } finally { this.newcomers?.end(); this.switches.end(); }
    this.renderMs = performance.now() - t0;
    this.info = { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles };
  }

  /** The frame that stands, for drawing again as often as it takes to time it (heat-probe.ts): nothing in it moves on, the fluid included. */
  again(draw: (stage: FxStage, world: THREE.Scene, cam: THREE.PerspectiveCamera, fxCam: THREE.PerspectiveCamera) => void): void {
    this.switches.begin(); this.newcomers?.begin();
    try { draw(this.spells.stage, this.scene, this.camera.cam, this.spells.fxCam); } finally { this.newcomers?.end(); this.switches.end(); }
  }

  debug(): string {
    return `draws ${this.info.calls}  tris ${(this.info.triangles / 1000).toFixed(0)}k  render ${this.renderMs.toFixed(1)}ms  baked ${this.ground.baked}  faded ${this.fader.count}  viewH ${this.camera.span().toFixed(1)}`;
  }
}

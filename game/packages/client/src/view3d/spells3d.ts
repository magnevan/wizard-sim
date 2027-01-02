import { nozzle } from './fx/foe-casts';
import { FIRST_TURRET } from './fx/turret';
/**
 * The spell effects in the game view: the effects kit (fx/) hosted on the court. A family with a real effect draws it
 * (fx/fire.ts, cold.ts, arcane.ts, earth.ts, water.ts, lightning.ts, life.ts, ice-stream.ts and the rest); every other
 * spell, and everything else the sim makes (walls, devices, wards, telegraphs, previews), draws as its stand-in
 * (fx/standins.ts: the sim's hit shape in the element's colour).
 *
 * The effects work in sim space (fx/from-sim.ts: sim (x, y) is three's (x, z), no offset) while the kit scene sits at
 * its own coordinates, the sim's origin at the room's toScene (scene-map.ts). Rather than move the kit (its stones,
 * decals and water are painted in world space), the effects are drawn with a second camera moved back by toScene
 * (FxStage.render's fxCamera), their lights sit in a group moved forward by it, and their ground heights are read at
 * the scene point (heightAt below).
 */
import * as THREE from 'three';
import { opt, optOn } from '../dev-options';
import { EL, MAX_SEATS, type World } from '@wizard-sim/sim';
import { ArcaneBeams } from './fx/arcane';
import { ColdNovas } from './fx/cold';
import { FireWaves } from './fx/fire-wave';
import { FluidCasts } from './fx/fluid-casts';
import { AirPaths } from './fx/air-path';
import { ArrowsFx } from './fx/arrows';
import { BlockedFx } from './fx/blocked';
import { FirePots } from './fx/fire-pots';
import { Might } from './fx/might';
import { EarthFx } from './fx/earth';
import { FireSpray } from './fx/fire';
import { FireFloor } from './fx/fire-floor';
import { floorWindow, SurfGrid, sprays, type SprayIn, type SprayKind, ICE_VOLLEY, rockKey, ROCK_STEAM } from './fx/from-sim';
import type { Offsets } from './corrections';
import { basinGlow } from './basin';
import { gardenGlow } from './garden';
import { SpellLights } from './fx/lights';
import { Infusion } from './fx/infusion';
import { AddedFx } from './fx/added';
import { Mending } from './fx/mending';
import { FirstUse } from './fx/first-use';
import { FxStage } from './fx/stage';
import { WeaponFx } from './fx/weapons';
import { Standins } from './fx/standins';
import { DeviceEvents } from './fx/device-events';
import { type Family } from './fx/standins-notes';
import { BodyStatuses } from './fx/statuses';
import { StatusHold } from './fx/status-hold';
import { ZoneFogs } from './fx/zone-fog';
import { ZoneSigils } from './fx/zone-sigil';
import { FloatingLights } from './fx/floating-light';
import { ForceFields } from './fx/force-field';
import { BoilFx } from './fx/boil';
import { QuenchFx } from './fx/quench';
import { CastCues } from './fx/cast-cues';
import { ArcaneNovas } from './fx/arcane-nova';
import { WaterFx } from './fx/water';
import { WeatherFx } from './fx/weather';
import { WetGround } from './fx/wet-ground';
import { SteamFx } from './fx/steam';
import { LightningFx } from './fx/lightning';
import { FlameArc } from './fx/arc-flame';
import { FrostArc } from './fx/arc-frost';
import { LifeArc } from './fx/arc-life';
import { ArcaneBoulder } from './fx/missile-arcane';
import { Fireball } from './fx/missile-fire';
import { FrostBoulder } from './fx/missile-frost';
import { IceVolley } from './fx/missile-ice';
import { MudBall } from './fx/missile-water';
import { SteamBoulder } from './fx/missile-steam';
import { LifeFx, healingSprays } from './fx/life';
import { IceStreamFx } from './fx/ice-stream';
import { StreamArcane } from './fx/stream-arcane';
import { StreamCold } from './fx/stream-cold';
import { StreamLightning } from './fx/stream-lightning';
import { StreamWater } from './fx/stream-water';
import { IceSpikesFx } from './fx/ice-spikes';
import { GuardsFx } from './fx/guards';
import type { Bodies3D } from './bodies';
import { IceBodiesFx } from './fx/ice-bodies';
import { WindupTells } from './fx/windup';
import { Rehearsal } from './fx/rehearsal';
import { loadTiming } from '../load-timing';
import { applyFxOff, fxOff } from './fx-off';
import { OFF_GROUND } from './fx/decal';
import { clearOf } from '../world/relief-map';
import { sceneX, sceneZ } from './scene-map';
import { prof } from '../profiler';
import type { Warded } from './fx/ward';

/** What the view hands each frame besides the world. */
export interface SpellFrame {
  /** How far toward the next step (0..1), for missiles in flight. */
  alpha?: number;
  /** The seat whose placement preview shows (-1: none). */
  localSeat?: number;
  /** The seats whose eyes the view has, where it isn't that one alone: a friend being watched, or all who share this screen. */
  eyes?: readonly number[];
  /** The world camera (scene space): the effects' camera is made from it. */
  cam?: THREE.PerspectiveCamera;
  groundY?: number;
  /** Where body i is drawn (sim u), when the view interpolates. */
  wardMesh?: (i: number) => THREE.Mesh | null;
  /** Those warded who are no bodies of the sim's. */
  warded?: readonly Warded[];
  guardAt?: Bodies3D['guardAt'];
  bearersOf?: Bodies3D['bearersOf'];
  /** Every part that can bear added elements, for the rehearsal to get ready. */
  wardrobeBearers?: Bodies3D['wardrobeBearers'];
  weaponAt?: Bodies3D['weaponAt'];
  weaponBase?: Bodies3D['weaponBase'];
  staffTip?: (i: number) => THREE.Vector3 | null;
  bodyAt?: (i: number) => [number, number];
  /** Ticks late that a seat's Blink of that tick began to be run (dash.ts). */
  dashLate?: (who: number, tick: number) => number;
  /** Where body i's spells leave its hands as drawn (sim x, height, sim y), or null: the spray's nozzle follows it. */
  castAt?: (i: number) => [number, number, number] | null;
  /** Where seat i's open hand is as drawn, the one without the staff, in castAt's terms. */
  openHand?: (i: number) => [number, number, number] | null;
}

/**
 * An effect that remembers the sim's events: each shown step adds what it saw, a rollback drops what came after its
 * tick (the replay sees it again), and a lab drawing another world forgets everything. Spells3D keeps one list of them,
 * so a new effect can't be left out of the replay, the rewind or the reset.
 */
interface EventLog { afterStep(w: World): void; rewind(tick: number): void; reset(): void }


/**
 * Each per-seat spray (fire.ts's FireSpray): the sprays() kind it draws, its mesh name, its element, the family whose
 * stand-in hides it, and its seed (base + seat × step).
 */
const SPRAYS: readonly { kind: SprayKind; name: string; el: 'fire' | 'cold' | 'water' | 'steam' | 'life'; family: Family; seed: [number, number] }[] = [
  { kind: 'fire', name: 'spray', el: 'fire', family: 'fire', seed: [11, 17] },
  { kind: 'cold', name: 'spray.cold', el: 'cold', family: 'cold', seed: [13, 19] },
  { kind: 'water', name: 'spray.water', el: 'water', family: 'water', seed: [17, 23] },
  { kind: 'scald', name: 'spray.steam', el: 'steam', family: 'steam', seed: [19, 29] },
  { kind: 'life', name: 'spray.life', el: 'life', family: 'life', seed: [23, 31] },
];

/** The rehearsal draws no further frame in one of the host's once this long is gone (ms): one that compiles can take seconds. */
const REHEARSE_MS = 40;

export class Spells3D {
  readonly stage = new FxStage();
  readonly lights = new SpellLights();
  /** The programs of a fight's set pieces (grave-magic.ts), made when its land is played rather than as it is first seen. */
  readonly pieces = new FirstUse();
  /** The lights' holder in the world scene, at the sim origin's scene point. */
  readonly lightRoot = new THREE.Group();
  /** The effects' camera: the world camera moved into sim space. */
  readonly fxCam = new THREE.PerspectiveCamera();
  private readonly weapons: WeaponFx;
  /** Every other spell's stand-in (fx/standins.ts). */
  readonly standins = new Standins();
  /** The Frost ring (fx/cold.ts), unless the stand-ins draw it (standins.standin.cold). */
  readonly cold = new ColdNovas();
  /** Freezing fog (Cold's Place, the sim's frost zones: fx/zone-fog.ts). */
  readonly fogs: ZoneFogs;
  /** The Steam cloud (Fire + Water, Place): zone-fog.ts turned over, rising and warm. */
  readonly steamClouds: ZoneFogs;
  /** The Arcane blast's fuse (Arcane's Place: fx/zone-sigil.ts). */
  readonly sigils: ZoneSigils;
  /** Sigil alone on Force (fx/floating-light.ts). */
  readonly floating = new FloatingLights();
  /** The Fire ring and the Fire burst, one travelling wave (fx/fire-wave.ts), unless the stand-ins draw Fire (standins.standin.fire). */
  readonly fireWaves = new FireWaves();
  /** The Fire, Frost, Steam, Water and Life sprays, and the wizards' rings and bursts, as a live fluid (fx/fluid-casts.ts). */
  private readonly fluid: FluidCasts;
  /** Its shaders, in the scene until they have compiled. */
  private readonly fluidShaders: THREE.Group;
  /** The Arcane ring and burst: Fire's wave in Arcane's colours (fx/fire-wave.ts, element EL.arcane). */
  readonly arcWaves = new FireWaves(EL.arcane);
  /** The Arcane shockwave as a magic circle and a shell (fx/arcane-nova.ts), the default; ?arcnova=wave: the plasma wave. */
  readonly arcNovas = new ArcaneNovas();
  /** What more runes add to any blast: dust, chips, light, a jolt. */
  readonly might: Might;
  /** Each seat's cast windup: motes drawn in to the hand (fx/windup.ts). */
  readonly windups = new WindupTells();
  /** One row per spray kind. Seat slots load up front, turret slots and all of Life's on demand, so a row can have holes. */
  private spraysBy: FireSpray[][] = SPRAYS.map(() => []);
  /** Water's Splash ring, burst, Douse and Rain (fx/water.ts). */
  readonly water = new WaterFx();
  /** Steam's ring, burst, Scald and scalded bodies (fx/steam.ts); its spray is the fluid's, its cloud zone-fog.ts's. */
  readonly steam = new SteamFx();
  /** Lightning's casts, Stunned and the scorch (fx/lightning.ts). */
  readonly lightning = new LightningFx();
  /** Life's beam, ring, burst, spring, Heal and healed bodies (fx/life.ts). */
  readonly life = new LifeFx();
  /** Ice's Shard stream: shards and the breath mist they leave (fx/ice-stream.ts). */
  readonly iceStream = new IceStreamFx();
  /** Ice's ring and burst: spikes out of the floor, the frost and chips they leave (fx/ice-spikes.ts). */
  readonly iceSpikes = new IceSpikesFx();
  /** Ice on bodies: shards stuck in them, a frozen body shattering, the ice melting where it falls. */
  readonly iceBodies = new IceBodiesFx();
  readonly guards = new GuardsFx();
  /** The world spells' weather (fx/weather.ts). */
  readonly weather: WeatherFx;
  /** Shield's barriers: the force field (fx/force-field.ts), unless the stand-ins draw them (standins.standin.shield). */
  readonly fields = new ForceFields();
  /** A puddle boiling into its steam cloud (fx/boil.ts). */
  private readonly boils: BoilFx;
  private readonly quenches: QuenchFx;
  /** A Binding back, a charge full: small cues at the caster (fx/cast-cues.ts). */
  private readonly cues: CastCues;
  /** The effect time of the last frame (s), for the impact's jolt at render. */
  private shakeAt = 0;
  private mightAt = 0;
  private grid: SurfGrid | null = null;
  private floor: FireFloor | null = null;
  /** Standing water and ice (fx/wet-ground.ts). */
  private wetGround: WetGround | null = null;
  /** Every Arcane beam (fx/arcane.ts); `.impact` picks its impact variant. */
  readonly arcane: ArcaneBeams;
  /** Plain Earth's rock in flight and its impact (fx/earth.ts); its stones sit in the world scene (lit, shadowed) under lightRoot. */
  readonly earth: EarthFx;
  /** The archers' arrows (fx/arrows.ts). */
  readonly arrows: ArrowsFx;
  /** Hits that a goblin's shield, a wheel or rock stopped (fx/blocked.ts). */
  readonly blocked: BlockedFx;
  /** The fire pots goblins throw (fx/fire-pots.ts). */
  private readonly pots: FirePots;
  /** What hangs off bodies with a status (fx/statuses.ts): flames, frost glints, sparks, drips. */
  readonly statuses: BodyStatuses;
  /** The bodies' statuses as drawn: a beam's wait for its line to arrive (fx/status-hold.ts). */
  private readonly hold = new StatusHold();
  /** A party gaining an element: the ball of its light into each wizard (fx/infusion.ts). */
  readonly infusion: Infusion;
  /** A wizard with X held at a machine: the light from their hands into it (fx/mending.ts). */
  readonly mending = new Mending();
  /** What comes off weapons and guards with added elements (fx/added.ts). */
  readonly added = new AddedFx();
  /** Every effect that remembers events, in the order they see each step (EventLog). */
  private readonly logs: EventLog[];
  private readonly releases = new DeviceEvents();
  /** The effect time and local seat of the last frame, for the infusion's jolt at render. */
  private infAt = 0;
  private infSeat = -1;
  private infJolt = new THREE.Vector3();
  /** The effects' rehearsal behind the loading screen (fx/rehearsal.ts), while it plays; once a page, with the stage's hold. */
  private rehearsal: Rehearsal | null = null;
  private rehearsed = optOn('norehearse');
  /** The frames the rehearsal has drawn, for the load's timing. */
  private rehearsalFrames = 0;
  /** The rehearsal draws the effects alone, small: what it warms doesn't depend on the scene or the size. */
  private readonly bare = new THREE.Scene();
  /** The lit meshes' materials the rehearsal has drawn with the world (newLit). */
  private readonly litDrawn = new Set<THREE.Material>();

  /** The one flight height of every projectile, whichever effect draws it. */
  private readonly air: AirPaths;

  /** The seats whose own effects (sprays, beams) are built: 0 to seats - 1. */
  private readonly seats: number;

  /** `heightAt(x, z)`: the scene's ground height (u) at scene point x, z. `seats`: fewer than every seat (the help preview casts with seat 0 alone). */
  constructor(world: THREE.Scene, private heightAt: (x: number, z: number) => number, opts: { seats?: number } = {}) {
    this.seats = opts.seats ?? MAX_SEATS;
    const h = (x: number, z: number) => this.simHeight(x, z);
    OFF_GROUND.at = (x, z) => clearOf(sceneX(x), sceneZ(z));
    this.lightRoot.add(this.lights.group);
    world.add(this.lightRoot);
    this.air = new AirPaths(h);
    this.standins.ground = h; this.standins.air = this.air;
    this.weapons = new WeaponFx(h, this.air);
    this.show(this.weapons.group, 'weapons');
    this.show(this.standins.group, 'standins');
    this.lit(this.standins.plants, 'hedge');
    this.arcane = new ArcaneBeams(h, this.seats);
    this.show(this.arcane.group, 'arcane');
    this.distort(this.arcane.haze, 'arcane.haze');
    this.cold.heightAt = h;
    this.show(this.cold.group, 'cold');
    this.fireWaves.heightAt = h;
    this.show(this.fireWaves.group, 'wave');
    const fluid = this.fluid = new FluidCasts(this.stage.scene, h);
    this.show(this.fluidShaders = fluid.prepare(), 'fluid.shaders');
    this.fireWaves.fluid = (v, age) => fluid.takes('fire', v, age); this.cold.fluid = (v, age) => fluid.takes('frost', v, age); this.steam.fluid = (v, age) => fluid.takes('steam', v, age);
    this.water.fluid = (v, age) => fluid.takes('water', v, age); this.life.fluid = (v, age) => fluid.takes('life', v, age);
    this.arcWaves.heightAt = h;
    this.show(this.arcWaves.group, 'arcwave');
    this.arcNovas.heightAt = h;
    this.show(this.arcNovas.group, 'arcnova');
    this.water.heightAt = h;
    this.show(this.water.group, 'water');
    this.steam.heightAt = h;
    this.show(this.steam.group, 'steam');
    this.lightning.heightAt = h;
    this.lightning.carry(EL.fire, new FlameArc(h));
    this.lightning.carry(EL.cold, new FrostArc(h));
    this.lightning.carry(EL.life, new LifeArc(h));
    this.show(this.lightning.group, 'lightning');
    this.life.heightAt = h; this.life.air = this.air;
    this.show(this.life.group, 'life');
    this.iceStream.heightAt = h; this.iceStream.air = this.air;
    this.standins.iceShard = (w, j) => this.iceStream.has(w, j);
    this.standins.streamChain = () => this.iceStream.drawsChain();
    this.standins.carriedRock = (w, j) => this.earth.drawsCarried(w, j);
    this.standins.carriedCharge = (spec) => this.earth.chargesCarried(spec);
    this.show(this.iceStream.group, 'ice');
    this.iceSpikes.heightAt = h;
    this.show(this.iceSpikes.group, 'ice.ring');
    this.lit(this.iceSpikes.meshes, 'ice.spikes');
    this.distort(this.iceSpikes.haze, 'ice.refract');
    this.guards.batch.ground = h;
    this.show(this.guards.batch.group, 'guards');
    this.iceBodies.heightAt = h;
    this.show(this.iceBodies.group, 'ice.bodies');
    this.lit(this.iceBodies.meshes, 'ice.bodies.meshes');
    this.show(this.windups.group, 'windup');
    this.might = new Might(h);
    this.lit(this.might.meshes, 'might.chips');
    this.show(this.might.group, 'might');
    this.earth = new EarthFx(h, this.air);
    const fireball = new Fireball(h, this.air), snowball = new FrostBoulder(h, this.air), mud = new MudBall(h, this.air), steamball = new SteamBoulder(h, this.air);
    fireball.hit.takes = (v, age) => fluid.takes('fire', v, age); snowball.hit.takes = (v, age) => fluid.takes('frost', v, age);
    mud.hit.takes = (v, age) => fluid.takes('water', v, age); steamball.hit.takes = (v, age) => fluid.takes('steam', v, age);
    this.earth.carry(EL.fire, fireball);
    this.earth.carry(EL.cold, snowball);
    this.earth.carry(EL.arcane, new ArcaneBoulder(h, this.air));
    this.earth.carry(EL.water, mud);
    this.earth.carry(ROCK_STEAM, steamball);
    const volley = new IceVolley(h, this.air);
    this.earth.carry(ICE_VOLLEY, volley);
    this.iceStream.alsoDraws = (w, j) => volley.byStream && rockKey(w, j) === ICE_VOLLEY;   // the volley's shards are the stream's
    // the Shard stream's extras (stream-extra.ts): each draws what its element changes where a shard lands
    this.iceStream.carry(EL.arcane, new StreamArcane(h));
    this.iceStream.carry(EL.lightning, new StreamLightning(h));
    this.lightning.streamHops = true;   // the chain's hops as Lightning's own
    this.iceStream.carry(EL.cold, new StreamCold(h));
    this.iceStream.carry(EL.water, new StreamWater(h));
    this.lit(this.earth.meshes, 'earth.rocks');
    this.show(this.earth.group, 'earth');
    this.arrows = new ArrowsFx(h, this.air);
    this.lit(this.arrows.meshes, 'arrows');
    this.pots = new FirePots(h);
    this.lit(this.pots.group, 'arrows.pots');
    this.show(this.arrows.group, 'arrows.air');
    this.blocked = new BlockedFx(h);
    this.lit(this.blocked.meshes, 'blocked.chips');
    this.show(this.blocked.group, 'blocked');
    this.statuses = new BodyStatuses(h);
    this.show(this.statuses.group, 'statuses');
    this.infusion = new Infusion(h);
    this.show(this.infusion.group, 'infusion');
    this.show(this.mending.group, 'mending');
    this.show(this.added.group, 'added');
    this.fogs = new ZoneFogs(h);
    this.show(this.fogs.group);
    this.steamClouds = new ZoneFogs(h, true);
    this.show(this.steamClouds.group);
    this.boils = new BoilFx(h);
    this.show(this.boils.group, 'boil');
    this.quenches = new QuenchFx(this.stage.scene, h);
    this.sigils = new ZoneSigils(h);
    this.show(this.sigils.group);
    this.lit(this.sigils.meshes, 'sigil.stones');
    this.show(this.floating.mesh, 'sigil.light');
    this.show(this.fields.group, 'field');
    this.cues = new CastCues(h);
    this.show(this.cues.group, 'cues');
    this.distort(this.fields.haze, 'field.refract');
    this.lightning.auraStandin = () => this.standins.standin.aura;
    this.lightning.orbitalStandin = () => this.standins.standin.orbit;
    this.lightning.beamDevices = () => this.real('sigil');
    this.distort(this.fields.coatHaze, 'coat.haze');
    this.weather = new WeatherFx(h);
    this.show(this.weather.group, 'weather');
    this.lit(this.weather.meshes, 'weather.rocks');
    this.distort(this.weather.haze, 'weather.heat');
    this.logs = [this.weather, this.weapons, this.standins, this.standins.orbit, this.cold, this.fireWaves, this.arcWaves, this.arcNovas, this.sigils, this.earth, this.arrows, this.blocked, this.infusion, this.mending, this.water, this.steam, this.lightning, this.life, this.iceStream, this.iceSpikes, this.guards, this.iceBodies, this.cues, this.boils, this.quenches, this.might];
  }

  /**
   * World `w` as the view draws it at effect time t: a beam's target holds its new statuses back until the beam's line
   * reaches it (fx/status-hold.ts). frame() draws the effects from it; the host draws the bodies from it too.
   */
  statusView(w: World, t: number): World { return this.hold.view(w, t, this.real('sigil')); }

  /** Whether family f draws its real effects (not its stand-ins: fx/standins.ts Standins.standin). */
  private real(f: Family): boolean { return !this.standins.standin[f]; }

  /** Frames drawn since the stage last held the picture back to compile. */
  private drawn = 0;
  /** An effect that is rarely there is in the scene only while it draws, or every frame walks it (check:frame-cost); it stays until its shaders have compiled. */
  private keep(o: THREE.Object3D, on: boolean, home: THREE.Object3D = this.stage.scene): void {
    if (on && !o.parent) home.add(o); else if (!on && o.parent && this.drawn > 2) o.removeFromParent();
  }
  /** Add an effect's group to the effects' scene; `name` is its ?fxoff= name (view3d/fx-off.ts). */
  private show(o: THREE.Object3D, name?: string): void { if (name) o.name = name; this.stage.scene.add(o); }
  /** Add lit meshes to the world scene, under the light root. */
  private lit(o: THREE.Object3D, name: string): void { o.name = name; this.lightRoot.add(o); }
  /** Add a refracting haze to the stage's distortion pass. */
  private distort(o: THREE.Object3D, name: string): void { o.name = name; this.stage.distort.add(o); }

  /** The floor's height (u) under sim point (x, z); 0 off the scene. It is handed on to effects as it stands, so it is bound. */
  /** The floor's height at a sim point: NaN where there is none, 0 there from `simHeight`. */
  private readonly floorHeight = (x: number, z: number): number => this.heightAt(sceneX(x), sceneZ(z));
  private readonly simHeight = (x: number, z: number): number => { const h = this.floorHeight(x, z); return Number.isNaN(h) ? 0 : h; };

  /** Make the fire effects (the painted sheets load with fx/fire-sheets.ts). */
  async load(): Promise<void> {
    const { simHeight } = this;
    for (let s = 0; s < this.seats; s++) {
      SPRAYS.forEach((d, k) => {
        if (d.el === 'life') return;   // (made at its first cast: only a shade, in the shader the others' use)
        const f = new FireSpray(d.seed[0] + s * d.seed[1], d.el);
        f.fan.heightAt = this.floorHeight;
        this.spraysBy[k].push(f);
        this.show(f.group, d.name);
      });
    }
    this.grid = new SurfGrid(simHeight);
    this.floor = new FireFloor(this.grid, 23);
    this.wetGround = new WetGround(this.grid, simHeight, this.weapons.frostCells);
    this.show(this.wetGround.decal.mesh, 'wet ground');
    this.show(this.floor.group, 'floor');
  }

  /** A rollback correction still easing out, per body (corrections.ts): a wizard's sprays and beams start where it is drawn. */
  nudge: Offsets | null = null;

  /** How well seat s's defence is fed (view3d/battery.ts fed01): a starved one's flame thins. */
  fedAt: ((w: World, seat: number) => number) | null = null;

  /** The world's sprays, Life's too, each lotus's as well fed as its battery is. */
  private fed(w: World): SprayIn[] {
    const all = sprays(w, this.real('sigil'));
    if (w.battery && this.fedAt) for (const p of all) if (p.seat < MAX_SEATS && w.battery.drive[p.seat] >= 0) p.fed = this.fedAt(w, p.seat);
    return [...all, ...healingSprays(w, this.real('sigil'))];
  }

  /** Update every spray of every seat from this tick's sprays (lights null between frames: the aim trails keep every tick). */
  private updateSprays(w: World, t: number, lights: SpellLights | null, castAt?: SpellFrame['castAt'], only?: (k: number) => boolean): void {
    const all = this.fed(w), off = this.nudge;
    if (off) for (const p of all) if (p.seat < MAX_SEATS) { p.x += off.x[p.seat]; p.z += off.y[p.seat]; }
    // Lazily allocate only combinations that actually fire. Keep updating
    // empty slots until the tail has cleared, just as for a player's spray.
    SPRAYS.forEach((d, k) => {
      const row = this.spraysBy[k];
      for (const p of all) {
        if ((p.seat < FIRST_TURRET && d.el !== 'life') || p.kind !== d.kind || row[p.seat]) continue;
        const f = new FireSpray(d.seed[0] + p.seat * d.seed[1], d.el);
        f.fan.heightAt = this.floorHeight;
        row[p.seat] = f;
        this.show(f.group, d.name);
      }
      row.forEach((f, slot) => {
        if (slot < FIRST_TURRET || (only && !only(k))) return;
        const p = all.find(q => q.seat === slot && q.kind === d.kind);
        if (!p && !f.group.visible) return;
        const at = nozzle(w, slot, t, this.simHeight);
        f.update(t, p ?? null, this.simHeight(at[0], at[2]), lights, at);
      });
    });
    for (let s = 0; s < this.seats; s++) {
      const ground = this.groundUnder(w, s);
      SPRAYS.forEach((d, k) => {
        if (only && !only(k)) return;
        this.spraysBy[k][s]?.update(t, all.find((p) => p.seat === s && p.kind === d.kind) ?? null, ground, lights, castAt?.(s) ?? null, (w.battery?.drive[s] ?? -1) >= 0);
      });
    }
  }

  /** The stage is compiling or settling, or the rehearsal plays or is still to come: the host's loading screen stays. */
  get busy(): boolean { return this.stage.busy || this.rehearsal !== null || (this.stage.hold && !this.rehearsed); }

  /**
   * After each shown step: the sprays' aim trails keep every tick, and the step's events become stand-ins. While the
   * rehearsal plays the game's steps aren't kept (offline the sim waits for the loading screen; online they're lost).
   */
  afterStep(w: World): void { if (!this.rehearsal) this.shownStep(w); }

  private shownStep(w: World): void {
    this.recordEvents(w);
    this.fields.afterStep(w);
    // the beams' trails keep every tick too, so sparks fly from where the beam was even in a frozen frame
    if (this.real('arcane')) this.arcane.update(w, w.clock[0] / 60, null, this.real('sigil'));
    if (this.spraysBy[0].length) this.updateSprays(w, w.clock[0] / 60, null);
  }

  /**
   * After a replayed step (rollback): its events, once each. The sprays' and the beam's aim trails aren't replayed: a
   * mispredicted sample stays until it ages out.
   */
  replayStep(w: World): void { if (this.rehearsal) return; this.recordEvents(w); this.fields.afterStep(w); }

  private recordEvents(w: World): void {
    const fx = this.releases.afterStep(w, this.standins.standin);
    this.standins.afterStep(w, fx);
    for (const l of this.logs) if (l !== this.standins) l.afterStep(fx);
  }

  /** A rewind put the world back to its tick: what came after is dropped (the replay brings it back). */
  rewind(w: World): void { if (this.rehearsal) return; this.releases.rewind(w.clock[0]); for (const l of this.logs) l.rewind(w.clock[0]); this.fields.rewind(w); }

  /** Each frame, before render: effect time `t` (s). */
  frame(w: World, t: number, o: SpellFrame = {}): void {
    // once the loading screen's shaders are compiled and settled, the rehearsal's world is drawn in place of the game's
    if (!this.rehearsed && this.stage.hold && !this.stage.busy && this.grid) { this.rehearsed = true; this.rehearsal = new Rehearsal(); this.rehearsalFrames = 0; }
    if (this.rehearsal && loadTiming.open?.now.stage === 'rehearsal') loadTiming.count(this.rehearsal.at, this.rehearsal.ticks, 'ticks', this.rehearsal.casting);
    if (this.rehearsal?.advance((x) => this.shownStep(x))) { w = this.rehearsal.world; t = w.clock[0] / 60; const ready = o.wardrobeBearers; o = { cam: o.cam, bearersOf: function* (i) { if (!i && ready) yield* ready(); } }; }
    else if (this.rehearsal) {
      loadTiming.note('rehearsal', `${this.rehearsal.ticks} ticks, ${this.rehearsalFrames} frames`);
      this.rehearsal = null; this.litDrawn.clear(); this.reset(); }
    this.drawn = this.stage.busy ? 0 : this.drawn + 1;
    w = this.statusView(w, t);
    this.lightRoot.position.set(sceneX(0), 0, sceneZ(0));
    if (o.cam) this.syncCam(o.cam);
    this.lights.begin();
    const alpha = o.alpha ?? 0;
    const bodyAt = (i: number): [number, number] => o.bodyAt?.(i) ?? [w.bodies.x[i], w.bodies.y[i]];
    // a family drawn as its stand-in (the lab's ?standins=all) hides its effects
    const sprayOn = SPRAYS.map((d) => this.real(d.family));
    this.spraysBy.forEach((row, k) => row.forEach(f => { f.group.visible &&= sprayOn[k]; }));
    const fireB = this.real('fire');
    if (this.floor) this.floor.group.visible &&= fireB;
    const view = floorWindow(w, o.cam && !this.rehearsal ? this.fxCam : undefined, o.groundY);
    if (this.grid && this.floor) {
      prof.begin('sprays'); this.updateSprays(w, t, this.lights, o.castAt, (k) => sprayOn[k]); prof.end();
      prof.begin('surface grid'); this.grid.update(w, view); prof.end();
      if (fireB) { prof.begin('fire floor'); this.floor.update(t, this.lights); prof.end(); }
    }
    this.arcane.group.visible = this.arcane.haze.visible = this.real('arcane');
    prof.begin('arcane beam'); if (this.arcane.group.visible) this.arcane.update(w, t, this.lights, this.real('sigil'), this.nudge); prof.end();
    this.cold.group.visible = this.real('cold');
    prof.begin('cold'); if (this.cold.group.visible) this.cold.update(t, this.lights); prof.end();
    this.fogs.group.visible = this.real('cold');
    prof.begin('fogs'); if (this.fogs.group.visible) this.fogs.update(w, t, (x, z) => this.simHeight(x, z), this.lights); prof.end();
    this.steamClouds.group.visible = this.real('steam');
    prof.begin('steam clouds'); if (this.steamClouds.group.visible) this.steamClouds.update(w, t, (x, z) => this.simHeight(x, z), this.lights, bodyAt, (x, y) => this.boils.steamFrom(x, y)); prof.end();
    this.boils.group.visible = this.real('water') && this.real('steam');
    if (this.boils.group.visible) this.boils.update(t, this.lights);
    this.quenches.update(t);
    this.sigils.group.visible = this.real('arcane');
    prof.begin('sigils'); if (this.sigils.group.visible) this.sigils.update(w, t, (x, z) => this.simHeight(x, z), this.lights); prof.end();
    this.keep(this.sigils.meshes, this.real('arcane') && this.sigils.stonesUp, this.lightRoot);
    prof.begin('fields');
    if (this.real('shield')) this.fields.update(w, t, (x, z) => this.simHeight(x, z), this.lights, o.cam && !this.rehearsal ? this.fxCam : undefined);
    else this.fields.hide();
    prof.end();
    this.fireWaves.group.visible = fireB;
    prof.begin('fire waves'); if (fireB) this.fireWaves.update(t, this.lights); prof.end();
    const arcWave = opt('arcnova') === 'wave';
    this.arcWaves.group.visible = this.real('arcane') && arcWave;
    if (this.arcWaves.group.visible) this.arcWaves.update(t, this.lights);
    this.arcNovas.group.visible = this.real('arcane') && !arcWave;
    prof.begin('arcane novas'); if (this.arcNovas.group.visible) this.arcNovas.update(t, this.fxCam, this.lights, o.localSeat ?? -1, o.castAt); prof.end();
    this.water.group.visible = this.real('water');
    prof.begin('water'); if (this.water.group.visible) this.water.update(w, t, this.lights); prof.end();
    this.steam.group.visible = this.real('steam');
    prof.begin('steam'); if (this.steam.group.visible) this.steam.update(w, t, this.lights, bodyAt); prof.end();
    this.lightning.group.visible = this.real('lightning');
    this.life.group.visible = this.real('life');
    prof.begin('life'); if (this.life.group.visible) this.life.update(w, t, this.lights, bodyAt, this.real('sigil')); prof.end();
    prof.begin('ice');
    if (!this.real('ice')) this.iceStream.group.visible = false;
    else this.iceStream.update(w, t, alpha, this.lights);
    this.iceSpikes.meshes.visible = this.iceSpikes.group.visible = this.real('ice');
    if (this.iceSpikes.group.visible) this.iceSpikes.update(w, t, this.lights);
    else this.iceSpikes.haze.visible = false;
    if (this.real('ice') && this.iceBodies.busy) this.iceBodies.update(w, t, this.lights);
    else { this.iceBodies.group.visible = false; this.iceBodies.meshes.visible = false; }
    prof.end();
    prof.begin('lightning'); if (this.lightning.group.visible) this.lightning.update(w, t, this.lights, bodyAt); prof.end();
    this.earth.meshes.visible = this.earth.group.visible = this.real('earth');
    prof.begin('earth');
    if (this.real('earth')) { this.earth.update(w, t, alpha, bodyAt, this.lights); this.shakeAt = t + alpha / 60; }
    prof.end();
    prof.begin('might'); this.might.update(t + alpha / 60, this.lights, this.busy); this.mightAt = t + alpha / 60; prof.end();
    prof.begin('arrows'); this.arrows.update(w, t, alpha); this.blocked.update(t, alpha, this.fxCam); this.keep(this.blocked.group, this.blocked.any); this.keep(this.blocked.meshes, this.blocked.any, this.lightRoot); this.pots.update(w, t, alpha); prof.end();
    // Burn's flare: the caster's flames surge up for a moment as the spell goes off, then settle into Burning; Chill's
    // (below 0): its frost bursts out round the caster
    const now = w.clock[0] + alpha;
    const pulse = (a: number, len: number): number => (a < 0.06 ? a / 0.06 : Math.max(0, 1 - (a - 0.06) / len));
    const flare = (i: number): number => {
      if (i >= MAX_SEATS) return 0;
      const f = pulse(this.standins.selfAge(i, now, EL.fire), 0.3);
      return f > 0 ? f : -pulse(this.standins.selfAge(i, now, EL.cold), 0.5);
    };
    prof.begin('statuses'); this.statuses.update(w, t, bodyAt, this.lights, flare); prof.end();
    prof.begin('windups'); this.windups.update(w, alpha, bodyAt, (x, y) => this.simHeight(x, y)); prof.end();
    this.infAt = t + alpha / 60; this.infSeat = o.localSeat ?? -1;
    prof.begin('infusion'); this.infusion.update(w, this.infAt, bodyAt, this.lights, this.fxCam); prof.end();
    prof.begin('mending'); this.keep(this.mending.group, this.mending.update(w, this.infAt, (x, y) => this.simHeight(x, y), this.lights, o.openHand)); prof.end();
    this.guards.batch.group.visible = this.real('guards');
    if (this.guards.batch.group.visible) this.guards.draw(w, t, this.fxCam, o.guardAt);
    this.weapons.draw(w, { t, alpha, weaponAt: o.weaponAt, weaponBase: o.weaponBase, lights: this.lights, wardMesh: o.wardMesh, castAt: o.castAt, bodyAt });
    prof.begin('added'); this.keep(this.added.group, this.added.update(t, o.bearersOf ?? (() => []), this.weapons.strands)); prof.end();
    if (this.wetGround) {   // after the weapons: they say which ice is their frost
      const wetOn = this.real('water') || this.real('ice');
      prof.begin('wet ground');
      if (wetOn) this.wetGround.update(w, t, this.real('water') ? this.water.rains : []); else this.wetGround.decal.cover(null);
      prof.end();
    }
    prof.begin('stand-ins'); this.standins.draw(w, { t, alpha, view, ice: this.grid?.ice, localSeat: o.localSeat ?? -1, cam: this.fxCam, lights: this.lights, wardMesh: o.wardMesh, warded: o.warded, staffTip: o.staffTip, castAt: o.castAt, bodyAt: o.bodyAt, dashLate: o.dashLate }); prof.end();
    prof.begin('fluid casts');
    this.fluid.update(w, t, this.fed(w).filter((p) => this.real(SPRAYS.find((d) => d.kind === p.kind)!.family)), o.castAt, this.standins.fireAuras, this.arcane.airs);
    this.keep(this.fluidShaders, false);
    prof.end();
    prof.begin('weather'); const sky = this.weather.update(w, t + alpha / 60, alpha, this.fxCam, this.lights, bodyAt, o.eyes ?? [Math.max(0, o.localSeat ?? 0)]); this.keep(this.weather.group, sky); this.keep(this.weather.meshes, sky, this.lightRoot); prof.end();
    this.cues.update(w, t, this.fxCam, bodyAt, this.lights, o.castAt);
    this.keep(this.floating.mesh, this.floating.update(w, t, alpha, this.fxCam, (x, y) => this.simHeight(x, y), this.lights));
    gardenGlow(w, alpha, bodyAt, this.lights, (x, y) => this.simHeight(x, y));
    basinGlow(w, this.lights, (x, y) => this.simHeight(x, y));
    if (fxOff('lights')) this.lights.begin();
    this.lights.end();
    applyFxOff([this.stage.scene, this.stage.distort, this.lightRoot]);
  }

  private syncCam(cam: THREE.PerspectiveCamera): void {
    this.fxCam.copy(cam);
    this.fxCam.position.x -= sceneX(0); this.fxCam.position.z -= sceneZ(0);
    this.fxCam.updateMatrixWorld();
  }

  /** FxStage.warmOnly, with the effects' own camera. */
  warmOnly(renderer: THREE.WebGLRenderer, world: THREE.Scene, cam: THREE.PerspectiveCamera, wants: (m: THREE.Material) => boolean, ready: (done: number, of: number) => void): Promise<void> {
    this.syncCam(cam);
    return this.stage.warmOnly(renderer, world, cam, this.fxCam, wants, ready);
  }

  /** The world and the effects, tone-mapped to the screen (or into `box` of it: FxStage.render). */
  render(renderer: THREE.WebGLRenderer, world: THREE.Scene, cam: THREE.PerspectiveCamera, box?: { x: number; y: number; w: number; h: number }): void {
    if (this.rehearsal) { this.renderRehearsal(renderer, world, cam); return; }
    for (const u of [this.fields.firstUse, this.standins.wards.firstUse, this.pieces]) {
      u.hold = this.stage.hold;
      if (u.hold && !this.stage.holding) u.step((m) => this.stage.compileSoon(renderer, this.fxCam, m), (m) => (renderer.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram);
    }
    // a rock's impact jolts the view for a moment (fx/earth-impact.ts shake), then the camera is put back
    let jolt = this.standins.standin.earth ? null : this.earth.shake(this.shakeAt);
    // the infusion's release jolts the receiver's view a little (fx/infusion.ts)
    const inf = this.infSeat >= 0 ? this.infusion.shake(this.infSeat, this.infAt, this.infJolt) : null;
    if (inf) jolt = jolt ? jolt.clone().add(inf) : inf;
    const big = this.might.shake(this.mightAt);
    if (big) jolt = jolt ? jolt.clone().add(big) : big;
    if (jolt) cam.position.add(jolt);
    this.syncCam(cam);
    prof.begin('fluid step'); prof.gpuBegin('fluid step'); this.fluid.step(renderer); prof.gpuEnd(); prof.end();
    this.stage.render(renderer, world, cam, box, this.fxCam);
    if (!this.rehearsed && this.stage.hold && !this.stage.busy) loadTiming.enter('rehearsal', 'the first casts');   // (named a frame before it starts)
    if (jolt) { cam.position.sub(jolt); cam.updateMatrixWorld(); this.syncCam(cam); }
  }

  /**
   * The rehearsal's frames, a few to each of the host's (each drawn the next frame on; REHEARSE_MS), into a small corner the loading
   * screen covers: only the effects, but with the world (and its shadows) when a lit mesh shows that it hasn't drawn yet.
   */
  private renderRehearsal(renderer: THREE.WebGLRenderer, world: THREE.Scene, cam: THREE.PerspectiveCamera): void {
    // (a room switch in the middle of it: the new scene is up and the rehearsal goes on)
    if (!this.stage.busy && loadTiming.open && loadTiming.open.now.stage !== 'rehearsal') loadTiming.enter('rehearsal');
    const t0 = performance.now();
    for (let k = 0; ; k++) {
      this.syncCam(cam);
      this.rehearsalFrames++;
      this.fluid.step(renderer, true);
      this.stage.render(renderer, this.newLit() ? world : this.bare, cam, { x: 0, y: 0, w: 64, h: 64 }, this.fxCam);
      if (k === 3 || performance.now() - t0 > REHEARSE_MS || !this.rehearsal || this.rehearsal.done) return;
      this.frame(this.rehearsal.world, 0, { cam });
    }
  }

  /**
   * Whether a lit mesh (the world scene's: rocks, spikes, ice) shows with a material the rehearsal hasn't drawn yet. Its
   * shadow's depth program compiles only when the shadow pass draws it.
   */
  private newLit(): boolean {
    let fresh = false;
    for (const g of this.lightRoot.children) if (g !== this.lights.group) g.traverseVisible((o) => {
      const m = o as THREE.InstancedMesh;
      if (!m.isMesh || m.count === 0) return;
      for (const mat of [m.material].flat()) if (!this.litDrawn.has(mat)) { this.litDrawn.add(mat); fresh = true; }
    });
    return fresh;
  }

  /** Forget every remembered event and the floor's burn ages (a lab drawing another world with the same effects). */
  reset(): void {
    this.releases.rewind(-1); this.air.reset();
    for (const l of this.logs) l.reset();
    this.fields.reset();
    this.floating.reset(); this.fogs.reset(); this.steamClouds.reset(); this.floor?.reset(); this.wetGround?.reset();
    for (const row of this.spraysBy) row.forEach(f => f.reset());
    this.arcane.reset(); this.fluid.reset();
  }

  /**
   * Free every effect's GPU resources and take the effects out of the world scene. The Spells3D can't be drawn after.
   * The painted sheets in fire-sheets.ts and the like are module-wide and stay.
   */
  dispose(): void {
    this.lightRoot.removeFromParent(); this.fluid.dispose();
    for (const d of [this.weapons, this.blocked, this.added, this.standins, this.arcane, this.cold, this.fogs, this.steamClouds, this.sigils, this.floating, this.fireWaves, this.arcWaves, this.arcNovas, this.windups, this.water, this.steam, this.lightning, this.life, this.iceStream, this.iceSpikes, this.guards, this.iceBodies, this.earth, this.arrows, this.pots, this.statuses, this.infusion, this.mending, this.fields, this.cues, this.boils, this.quenches, this.might, this.weather, this.floor, this.wetGround, this.grid, this.stage]) d?.dispose();
    for (const row of this.spraysBy) row.forEach(f => f.dispose());
    this.spraysBy = SPRAYS.map(() => []); this.floor = null; this.wetGround = null; this.grid = null;
  }

  /**
   * After each step, when the host doesn't draw every step (a lab stepping a world on to a frozen moment): the fire
   * floor notes which cells lit and went out this tick, as a game frame would, so a frame drawn later shows each cell at
   * its true age (flaring, burning, charring) rather than all of it found burning at once.
   */
  watchFloor(w: World): void {
    if (!this.grid || !this.floor || this.standins.standin.fire) return;
    this.grid.update(w);
    this.floor.update(w.clock[0] / 60, null);
    this.wetGround?.watch(w, w.clock[0] / 60);
  }

  /** The air moved on to the frame just prepared, when the host doesn't draw it (the lab, on its way to a frozen moment): what hangs in it comes from every step before. */
  watchAir(r: THREE.WebGLRenderer): void { this.fluid.step(r); }

  private groundUnder(w: World, s: number): number { return this.simHeight(w.bodies.x[s], w.bodies.y[s]); }
}
